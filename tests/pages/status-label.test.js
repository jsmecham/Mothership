import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, forced, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a status label', () => {
  it('is a small capsule of words, in the middle of its line', async () => {
    const { page, problems } = await pages.open('status-label');
    const label = await box(page, '#neutral');
    const radius = Number.parseFloat(await style(page, '#neutral', 'border-top-left-radius'));
    expect(radius).toBeGreaterThanOrEqual(label.height / 2 - 1);
    expect(Number.parseFloat(await style(page, '#neutral', 'font-size'))).toBeLessThan(
      Number.parseFloat(await style(page, 'body', 'font-size')),
    );
    // Labels of every tone share a line.
    const centers = await Promise.all(
      ['#neutral', '#positive', '#caution', '#destructive'].map(async (id) => {
        const { top, height } = await box(page, id);
        return top + height / 2;
      }),
    );
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1.5);
    expect(problems).toEqual([]);
  });

  it('leads each tone but the neutral one with its glyph, in the color of its words', async () => {
    const { page } = await pages.open('status-label');
    const glyphs = {
      '#positive': 'check-circle',
      '#caution': 'exclamation-circle',
      '#destructive': 'xmark-circle',
    };
    for (const [id, name] of Object.entries(glyphs)) {
      const glyph = await page.locator(id).evaluate((label) => {
        const svg = /** @type {SVGElement} */ (label.firstElementChild);
        const words = Number.parseFloat(getComputedStyle(label).fontSize);
        const { width, height } = svg.getBoundingClientRect();
        return {
          href: svg.querySelector('use')?.getAttribute('href') ?? '',
          first: label.firstChild === svg,
          inked: getComputedStyle(svg).fill === getComputedStyle(label).color,
          sized: width === height && width > words && width < words * 1.5,
        };
      });
      expect(glyph.href, id).toContain(`glyphs/${name}.svg#glyph`);
      expect({ ...glyph, href: undefined }, id).toEqual({
        href: undefined,
        first: true,
        inked: true,
        sized: true,
      });
    }
    expect(await page.locator('#neutral svg').count()).toBe(0);
    const color = (/** @type {string} */ id) => style(page, id, 'color');
    expect(
      new Set(await Promise.all(['#neutral', '#positive', '#caution', '#destructive'].map(color)))
        .size,
    ).toBe(4);
  });

  it('takes a tone of the page’s own as two properties: the color of its tint and of its words', async () => {
    const { page } = await pages.open('status-label');
    await page.evaluate(() => {
      const label = /** @type {HTMLElement} */ (document.getElementById('neutral'));
      label.style.setProperty('--status-label-tone', 'rgb(0, 0, 200)');
      label.style.setProperty('--status-label-ink', 'rgb(1, 2, 3)');
    });
    expect(await style(page, '#neutral', 'color')).toBe('rgb(1, 2, 3)');
    // The capsule is the tone, thinned to a tint.
    expect(await style(page, '#neutral', 'background-color')).toMatch(
      /^color\(srgb 0 0 0\.78\d* \/ 0\.12\)$/,
    );
  });

  it.each(
    /** @type {const} */ (['light', 'dark']).flatMap((scheme) =>
      /** @type {const} */ (['no-preference', 'more']).map(
        (contrast) => /** @type {const} */ ([scheme, contrast]),
      ),
    ),
  )(
    'keeps its words legible on its tint on every surface, %s with %s contrast',
    async (scheme, contrast) => {
      const { page } = await pages.open('status-label', {
        ...desktop,
        colorScheme: scheme,
        contrast,
      });
      const failures = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = /** @type {CanvasRenderingContext2D} */ (
          canvas.getContext('2d', { willReadFrequently: true })
        );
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
        const read = (/** @type {string} */ token) => {
          const probe = document.createElement('i');
          document.body.append(probe);
          probe.style.setProperty('color', `var(${token})`);
          const color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        };
        const found = [];
        for (const tone of ['#neutral', '#positive', '#caution', '#destructive']) {
          const label = /** @type {Element} */ (document.querySelector(tone));
          const { backgroundColor, color } = getComputedStyle(label);
          for (const level of [
            '--background',
            '--background-grouped',
            '--background-grouped-secondary',
            '--background-grouped-tertiary',
          ]) {
            const contrast = ratio(paint(color), paint(read(level), backgroundColor));
            if (contrast < 4.5) {
              found.push(`${tone} on ${level}: ${contrast.toFixed(2)}`);
            }
          }
        }
        return found;
      });
      expect(failures).toEqual([]);
    },
  );

  it('keeps the trailing edge of a list row, and leaves the row its words', async () => {
    const { page } = await pages.open('status-label');
    const row = await box(page, '#row');
    const label = await box(page, '#in-row');
    expect(row.right - label.right).toBeLessThan(20);
    // A label too long for the row wraps inside its capsule, and takes no more
    // than its share of the row.
    const long = await box(page, '#rows li:nth-child(2) .status-label');
    expect(long.width).toBeLessThanOrEqual(row.width * 0.6 + 1);
    expect(long.height).toBeGreaterThan(label.height);
  });

  it('keeps an edge and its glyph under forced colors', async () => {
    const { page } = await pages.open('status-label', forced);
    expect(await style(page, '#neutral', 'border-top-style')).toBe('solid');
    const glyph = await page
      .locator('#destructive svg')
      .evaluate((svg) => [getComputedStyle(svg).fill, getComputedStyle(svg).color]);
    expect(glyph[0]).toBe(glyph[1]);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'status-label')).toEqual([]);
  });
});
