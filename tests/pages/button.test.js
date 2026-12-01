import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  box,
  desktop,
  forced,
  legibility,
  overflowing,
  phone,
  startPages,
  style,
} from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a button', () => {
  it('fills a prominent button with the nearest accent', async () => {
    const { page, problems } = await pages.open('button');
    expect(await style(page, '#default', 'background-color')).toBe('rgb(0, 113, 227)');
    expect(await style(page, '#outer', 'background-color')).toBe('rgb(233, 21, 45)');
    expect(await style(page, '#inner', 'background-color')).toBe('rgb(0, 137, 50)');
    expect(problems).toEqual([]);
  });

  it('takes its height from the nearest control size', async () => {
    const { page } = await pages.open('button', desktop);
    const height = async (/** @type {string} */ id) =>
      Number.parseFloat(await style(page, `#${id}`, 'min-block-size'));

    const sizes = await Promise.all(
      ['mini', 'small', 'regular', 'large', 'extra-large'].map(height),
    );
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(5);
    expect(await height('nested')).toBe(sizes[1]);
  });

  it('is at least 44px tall under a coarse pointer, whatever its size', async () => {
    const { page } = await pages.open('button');
    const coarse = await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches);
    const height = Number.parseFloat(await style(page, '#mini', 'min-block-size'));
    expect(height).toBeGreaterThanOrEqual(coarse ? 44 : 28);
  });

  it('wraps a long label inside the button', async () => {
    const { page } = await pages.open('button');
    const long = await box(page, '#long-button');
    const label = await box(page, '#long-button', { text: true });
    expect(long.height).toBeGreaterThan((await box(page, '#short-button')).height);
    expect(label.top).toBeGreaterThanOrEqual(long.top + 4);
    expect(label.bottom).toBeLessThanOrEqual(long.bottom - 4);
    expect(long.right).toBeLessThanOrEqual(phone.viewport.width);
  });

  it('marks the action Return confirms and the one that destroys', async () => {
    const { page } = await pages.open('button');
    expect(await style(page, '#primary', 'font-weight')).toBe('600');
    expect(await style(page, '#destructive', 'color')).not.toBe(
      await style(page, '#regular', 'color'),
    );
  });

  it.each(
    /** @type {const} */ (['light', 'dark']).flatMap((scheme) =>
      /** @type {const} */ (['no-preference', 'more']).map(
        (contrast) => /** @type {const} */ ([scheme, contrast]),
      ),
    ),
  )(
    "keeps a filled button's words legible at rest, under the pointer and pressed, %s with %s contrast",
    async (scheme, contrast) => {
      const { page } = await pages.open('button', { ...desktop, colorScheme: scheme, contrast });
      for (const id of ['#default', '#outer', '#inner', '#prominent-destructive', '#pressed']) {
        expect.soft(await legibility(page, id), `${id} at rest`).toBeGreaterThanOrEqual(4.5);
        await page.locator(id).hover();
        expect
          .soft(await legibility(page, id), `${id} under the pointer`)
          .toBeGreaterThanOrEqual(4.5);
        await page.mouse.down();
        expect.soft(await legibility(page, id), `${id} pressed`).toBeGreaterThanOrEqual(4.5);
        await page.mouse.move(0, 0);
        await page.mouse.up();
      }
    },
  );

  it('fills a button that is pressed, and leaves one that is not as any other', async () => {
    const { page } = await pages.open('button');
    expect(await style(page, '#pressed', 'background-color')).toBe(
      await style(page, '#default', 'background-color'),
    );
    expect(await style(page, '#unpressed', 'background-color')).toBe(
      await style(page, '#regular', 'background-color'),
    );
    // The two are one size, so pressing it moves nothing.
    expect((await box(page, '#pressed')).width).toBe((await box(page, '#unpressed')).width);
  });

  it('turns the state of a pressed button over when it is pressed again', async () => {
    const { page, problems } = await pages.open('button');
    const state = (/** @type {string} */ id) => page.locator(`#${id}`).getAttribute('aria-pressed');
    await page.locator('#unpressed').click();
    await expect.poll(() => state('unpressed')).toBe('true');
    await page.locator('#unpressed').click();
    await expect.poll(() => state('unpressed')).toBe('false');
    // A page that handles the press itself keeps the state it has.
    await page.evaluate(() => {
      document
        .getElementById('pressed')
        ?.addEventListener('click', (event) => event.preventDefault());
    });
    await page.locator('#pressed').click();
    expect(await state('pressed')).toBe('true');
    // A button that holds no state gains none.
    await page.locator('#regular').click();
    expect(await state('regular')).toBeNull();
    expect(problems).toEqual([]);
  });

  it('shows an activity indicator before the label of a busy button, and takes no presses', async () => {
    const { page } = await pages.open('button');
    const indicator = (/** @type {string} */ id) =>
      page.evaluate((id) => {
        const style = getComputedStyle(
          /** @type {Element} */ (document.getElementById(id)),
          '::before',
        );
        return {
          shown: style.content !== 'none',
          turning: style.animationName,
          width: style.width,
        };
      }, id);
    const busy = await indicator('busy');
    expect(busy.shown).toBe(true);
    expect(busy.turning).toBe('activity-indicator-turn');
    expect(Number.parseFloat(busy.width)).toBeGreaterThan(12);
    expect((await indicator('idle')).shown).toBe(false);
    expect(await style(page, '#busy', 'pointer-events')).toBe('none');
    // The indicator is beside the label, in the button's one line.
    expect((await box(page, '#busy')).height).toBe((await box(page, '#idle')).height);
    expect((await box(page, '#busy')).width).toBeGreaterThan((await box(page, '#idle')).width);
  });

  it('gives a link the same shape as a button', async () => {
    const { page } = await pages.open('button', desktop);
    for (const property of ['min-block-size', 'border-top-left-radius', 'background-color']) {
      expect(await style(page, '#link', property)).toBe(await style(page, '#regular', property));
    }
  });

  it('hands an unstyled button back to the browser', async () => {
    const { page } = await pages.open('button', desktop);
    expect(await style(page, '#unstyled', 'border-top-left-radius')).not.toBe(
      await style(page, '#regular', 'border-top-left-radius'),
    );
  });

  it('keeps an edge under forced colors, where a fill is not drawn, and fills the key action', async () => {
    const { page, problems } = await pages.open('button', forced);
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    expect(await style(page, '#link', 'border-top-style')).toBe('solid');
    expect(await style(page, '#link', 'border-top-width')).toBe('1px');
    // The key action says its colors are its own, and they are a person's chosen pair.
    expect(await style(page, '#default', 'forced-color-adjust')).toBe('none');
    expect(await style(page, '#default', 'background-color')).not.toBe(
      await style(page, '#link', 'background-color'),
    );
    // The spokes of a busy button are a gradient, drawn only on those terms.
    const spokes = await page
      .locator('#busy')
      .evaluate((button) => getComputedStyle(button, '::before').forcedColorAdjust);
    expect(spokes).toBe('none');
    expect(problems).toEqual([]);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'button')).toEqual([]);
  });
});
