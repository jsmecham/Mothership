import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, overflowing, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * What a value computes to on the first element matching a selector, as the
 * property given. A token is read where it is used, since a custom property on
 * its own computes to the text it was written as.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {string} value
 * @param {string} [property]
 */
function resolve(page, selector, value, property = 'color') {
  return page.evaluate(
    ({ selector, value, property }) => {
      const element = /** @type {HTMLElement} */ (document.querySelector(selector));
      element.style.setProperty(property, value);
      const resolved = getComputedStyle(element).getPropertyValue(property);
      element.style.removeProperty(property);
      return resolved;
    },
    { selector, value, property },
  );
}

/**
 * The red, green and blue of a computed color, each from 0 to 255.
 *
 * @param {string} color `rgb(…)`, or `color(srgb …)` as a color mix computes to.
 */
function channels(color) {
  const numbers = (color.match(/-?[\d.]+/g) ?? []).map(Number);
  return color.startsWith('color(') ? numbers.slice(0, 3).map((n) => n * 255) : numbers.slice(0, 3);
}

/**
 * The WCAG contrast ratio of two computed colors.
 *
 * @param {string} first
 * @param {string} second
 */
function contrast(first, second) {
  const luminance = (/** @type {string} */ color) => {
    const [red, green, blue] = channels(color).map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('the environment', () => {
  it('gives an accent to everything inside, and the nearest accent wins', async () => {
    const { page, problems } = await pages.open('tokens');
    expect(await resolve(page, '#default', 'var(--accent)')).toBe('rgb(0, 113, 227)');
    expect(await resolve(page, '#outer', 'var(--accent)')).toBe('rgb(233, 21, 45)');
    expect(await resolve(page, '#inner', 'var(--accent)')).toBe('rgb(0, 137, 50)');
    expect(problems).toEqual([]);
  });

  it.each(['light', 'dark'])('keeps every accent readable in the %s appearance', async (scheme) => {
    const { page } = await pages.open('tokens', {
      ...desktop,
      colorScheme: /** @type {'light' | 'dark'} */ (scheme),
    });
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('[data-accent]')].map((accent) => accent.className),
    );

    expect(names).toHaveLength(12);
    for (const name of names) {
      const read = (/** @type {string} */ token) => resolve(page, `.${name}`, `var(${token})`);
      const [fill, label, link, ground] = await Promise.all(
        ['--accent', '--accent-label', '--link', '--background'].map(read),
      );
      expect(contrast(fill, label), `${name} label on its fill`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(link, ground), `${name} as text on the page`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['light', 'dark'])(
    'strengthens every system color under increased contrast in the %s appearance',
    async (scheme) => {
      const colorScheme = /** @type {'light' | 'dark'} */ (scheme);
      const usual = await pages.open('tokens', { ...desktop, colorScheme });
      const more = await pages.open('tokens', { ...desktop, colorScheme, contrast: 'more' });
      expect(await more.page.evaluate(() => matchMedia('(prefers-contrast: more)').matches)).toBe(
        true,
      );
      const ground = await resolve(more.page, '#default', 'var(--background)');
      for (const name of [
        'red',
        'orange',
        'yellow',
        'green',
        'mint',
        'teal',
        'cyan',
        'blue',
        'indigo',
        'purple',
        'pink',
        'brown',
        'gray',
      ]) {
        const before = await resolve(usual.page, '#default', `var(--${name})`);
        const after = await resolve(more.page, '#default', `var(--${name})`);
        // Stronger than it was, and enough for a shape to be seen on the page.
        expect(contrast(after, ground), name).toBeGreaterThan(contrast(before, ground));
        expect(contrast(after, ground), name).toBeGreaterThanOrEqual(3);
      }
      // The lighter grays are surfaces, and move toward the text with the rest.
      for (const name of ['gray-2', 'gray-3', 'gray-4', 'gray-5', 'gray-6']) {
        const before = await resolve(usual.page, '#default', `var(--${name})`);
        const after = await resolve(more.page, '#default', `var(--${name})`);
        expect(contrast(after, ground), name).toBeGreaterThan(contrast(before, ground));
      }
    },
  );

  it.each(
    /** @type {const} */ (['light', 'dark']).flatMap((scheme) =>
      /** @type {const} */ (['no-preference', 'more']).map(
        (contrast) => /** @type {const} */ ([scheme, contrast]),
      ),
    ),
  )(
    'keeps text legible on every surface it sits on, %s with %s contrast',
    async (scheme, contrast) => {
      const { page } = await pages.open('tokens', {
        ...desktop,
        colorScheme: /** @type {'light' | 'dark'} */ (scheme),
        contrast: /** @type {'no-preference' | 'more'} */ (contrast),
      });
      // Each text color on each surface: the page, each grouped level, and a
      // button at rest on each, its translucent fill laid over that level. A
      // presentation lifts its grouped levels to values these already include.
      const failures = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = /** @type {CanvasRenderingContext2D} */ (
          canvas.getContext('2d', { willReadFrequently: true })
        );
        /** Lay colors over one another and read the pixel they make. */
        const paint = (/** @type {string[]} */ ...colors) => {
          context.clearRect(0, 0, 1, 1);
          for (const color of colors) {
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
          }
          return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const luminance = (/** @type {number[]} */ rgb) =>
          rgb
            .map((value) => {
              const part = value / 255;
              return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
            })
            .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
        const ratio = (/** @type {number[]} */ one, /** @type {number[]} */ other) => {
          const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
          return (light + 0.05) / (dark + 0.05);
        };
        /** A token's value, as an element in a subtree with the given class reads it. */
        const read = (/** @type {string} */ token, /** @type {string} */ within = '') => {
          const holder = document.body.appendChild(document.createElement('div'));
          holder.className = within;
          const probe = holder.appendChild(document.createElement('i'));
          probe.style.setProperty('color', `var(${token})`);
          const color = getComputedStyle(probe).color;
          holder.remove();
          return color;
        };
        const fill = read('--fill');
        /** @type {Record<string, number[]>} */
        const surfaces = {};
        for (const level of [
          '--background',
          '--background-grouped',
          '--background-grouped-secondary',
          '--background-grouped-tertiary',
          '--background-elevated',
        ]) {
          surfaces[level] = paint(read(level));
          surfaces[`a button on ${level}`] = paint(read(level), fill);
        }
        const accents = [...document.querySelectorAll('[data-accent]')].map(
          (accent) => accent.className,
        );
        const inks = [
          ...['--label', '--label-secondary', '--link', '--destructive'].map((token) => ({
            name: token,
            color: read(token),
          })),
          ...accents.map((accent) => ({
            name: `--link in .${accent}`,
            color: read('--link', accent),
          })),
        ];
        const found = [];
        for (const ink of inks) {
          for (const [surface, ground] of Object.entries(surfaces)) {
            const contrast = ratio(paint(ink.color), ground);
            if (contrast < 4.5) found.push(`${ink.name} on ${surface}: ${contrast.toFixed(2)}`);
          }
        }
        return found;
      });
      expect(failures).toEqual([]);
    },
  );

  it('holds a subtree in one appearance, and the nearest appearance wins', async () => {
    const { page } = await pages.open('tokens', { ...desktop, colorScheme: 'light' });
    expect(await resolve(page, '#dark', 'var(--label)')).toBe('rgb(245, 245, 247)');
    expect(await resolve(page, '#light', 'var(--label)')).toBe('rgb(29, 29, 31)');
  });

  it('sizes controls by the nearest control size', async () => {
    const { page } = await pages.open('tokens', desktop);
    const height = async (/** @type {string} */ id) =>
      Number.parseFloat(await resolve(page, `#${id}`, 'var(--control-height)', 'min-block-size'));

    const sizes = await Promise.all(
      ['mini', 'small', 'regular', 'large', 'extra-large'].map(height),
    );
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(5);
    expect(await height('nested')).toBe(sizes[1]);
  });

  it('asks 44px of a target under a coarse pointer, and 28px otherwise', async () => {
    const target = async (
      /** @type {import('playwright').BrowserContextOptions | undefined} */ options,
    ) => {
      const { page } = await pages.open('tokens', options);
      const coarse = await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches);
      const size = Number.parseFloat(
        await resolve(page, '#regular', 'var(--target-size)', 'min-block-size'),
      );
      return { coarse, size };
    };
    for (const { coarse, size } of [await target(undefined), await target(desktop)]) {
      expect(size).toBe(coarse ? 44 : 28);
    }
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'tokens')).toEqual([]);
  });
});
