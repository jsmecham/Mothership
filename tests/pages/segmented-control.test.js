import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a segmented control', () => {
  it('gives its segments equal widths, in one row as tall as a button', async () => {
    const { page, problems } = await pages.open('segmented-control');
    const segments = await Promise.all(
      ['#none', '#low', '#medium', '#high'].map((segment) => box(page, segment)),
    );
    expect(new Set(segments.map((segment) => segment.width)).size).toBe(1);
    expect(new Set(segments.map((segment) => segment.top)).size).toBe(1);
    expect((await box(page, '#priority')).height).toBe((await box(page, '#button')).height);
    expect(problems).toEqual([]);
  });

  it('centers a label in its segment, however tall the segment is', async () => {
    const { page } = await pages.open('segmented-control');
    const segment = await box(page, '#tall');
    // The words alone: the radio button covers the whole segment.
    const text = await page.evaluate(() => {
      const label = /** @type {HTMLElement} */ (document.getElementById('tall'));
      const range = document.createRange();
      range.selectNodeContents(/** @type {Node} */ (label.lastChild));
      const { left, right, top, bottom, height } = range.getBoundingClientRect();
      return { left, right, top, bottom, height };
    });
    expect(segment.height).toBeGreaterThan(text.height + 8);
    // Within the room a line leaves above and below its letters.
    expect(Math.abs(text.top - segment.top - (segment.bottom - text.bottom))).toBeLessThan(2);
    expect(Math.abs(text.left - segment.left - (segment.right - text.right))).toBeLessThan(2);
  });

  it('raises one surface beneath the chosen segment, which slides to the next choice', async () => {
    const { page } = await pages.open('segmented-control');
    /** Where the raised surface is, measured from the control's own edge. */
    const surface = () =>
      page.evaluate(() => {
        const control = /** @type {HTMLElement} */ (document.getElementById('priority'));
        const style = getComputedStyle(control, '::before');
        return {
          left: control.getBoundingClientRect().left + Number.parseFloat(style.left),
          width: Number.parseFloat(style.width),
          raised: style.boxShadow !== 'none',
        };
      });
    const none = await box(page, '#none');
    const medium = await box(page, '#medium');
    const rest = await surface();
    expect(rest.raised).toBe(true);
    expect(rest.left).toBeCloseTo(none.left, 0);
    expect(rest.width).toBeCloseTo(none.width, 0);

    await page.getByRole('radio', { name: 'Medium' }).check();
    // On its way, the surface is between the two segments.
    await expect
      .poll(async () => {
        const { left } = await surface();
        return left > none.left + 1 && left < medium.left - 1;
      })
      .toBe(true);
    await expect.poll(async () => Math.round((await surface()).left)).toBe(Math.round(medium.left));
    // The segments themselves stay flat.
    expect(await style(page, '#medium', 'box-shadow')).toBe('none');
  });

  it('moves the surface at once under reduced motion', async () => {
    const { page } = await pages.open('segmented-control', { reducedMotion: 'reduce' });
    const duration = await page.evaluate(() => {
      const control = /** @type {HTMLElement} */ (document.getElementById('priority'));
      return Number.parseFloat(getComputedStyle(control, '::before').transitionDuration);
    });
    expect(duration).toBeLessThan(0.01);
  });

  it('sets the chosen segment into the glass of a toolbar, where among content it is raised', async () => {
    const surface = (
      /** @type {import('playwright').Page} */ page,
      /** @type {string} */ control,
    ) =>
      page.evaluate((control) => {
        const element = /** @type {HTMLElement} */ (document.querySelector(control));
        const style = getComputedStyle(element, '::before');
        return { color: style.backgroundColor, shadow: style.boxShadow };
      }, control);

    for (const colorScheme of /** @type {const} */ (['light', 'dark'])) {
      const { page } = await pages.open('segmented-control', { colorScheme });
      expect(await style(page, '#in-toolbar', 'backdrop-filter')).not.toBe('none');
      const set = await surface(page, '#in-toolbar');
      const raised = await surface(page, '#priority');
      expect(set.color).not.toBe(raised.color);
      expect(set.shadow).toBe('none');
      expect(raised.shadow).not.toBe('none');
    }
  });

  it('keeps every label at one weight, so choosing a segment moves none', async () => {
    const { page } = await pages.open('segmented-control');
    expect(await style(page, '#none', 'font-weight')).toBe(
      await style(page, '#low', 'font-weight'),
    );
  });

  it('gives its chosen segment more room, and its labels less size, on glass', async () => {
    const { page } = await pages.open('segmented-control');
    expect(Number.parseFloat(await style(page, '#in-toolbar', 'padding-top'))).toBeGreaterThan(
      Number.parseFloat(await style(page, '#priority', 'padding-top')),
    );
    expect(Number.parseFloat(await style(page, '#in-toolbar', 'font-size'))).toBeLessThan(
      Number.parseFloat(await style(page, '#priority', 'font-size')),
    );
    expect((await box(page, '#in-toolbar')).height).toBe(44);
  });

  it('takes a tap anywhere in a segment', async () => {
    const { page } = await pages.open('segmented-control');
    const high = await box(page, '#high');
    await page.touchscreen.tap(high.right - 4, high.top + high.height / 2);
    expect(await page.getByRole('radio', { name: 'High' }).isChecked()).toBe(true);
  });

  it('takes a tap to the edges of its track, which are as tall as a target', async () => {
    const { page } = await pages.open('segmented-control');
    const track = await box(page, '#priority');
    const low = await box(page, '#low');
    expect(track.height).toBeGreaterThanOrEqual(44);
    // A segment is drawn inside the track, shorter than a target.
    expect(low.height).toBeLessThan(track.height);
    /** The value of the radio button found at a point, if one is there. */
    const at = (/** @type {number} */ x, /** @type {number} */ y) =>
      page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.closest('input')?.value ?? null,
        [x, y],
      );
    // The point is found exactly, as a browser that does not move a tap would.
    // Its target is the track's full height, and the end segments reach its ends.
    const middle = track.top + track.height / 2;
    expect(await at(low.left + low.width / 2, track.top + 1)).toBe('1');
    expect(await at(low.left + low.width / 2, track.bottom - 1)).toBe('1');
    expect(await at(track.right - 1, middle)).toBe('3');
    expect(await at(track.left + 1, middle)).toBe('0');
  });

  it('moves the choice with the arrow keys, and shows where focus is', async () => {
    const { page } = await pages.open('segmented-control');
    // Tab reaches the control once, at its chosen segment.
    while (
      !(await page
        .getByRole('radio', { name: 'None' })
        .evaluate((radio) => radio.matches(':focus')))
    ) {
      await page.keyboard.press('Tab');
    }
    await page.keyboard.press('ArrowRight');
    expect(await page.getByRole('radio', { name: 'Low' }).isChecked()).toBe(true);
    expect(await style(page, '#low', 'outline-style')).toBe('solid');
    expect(await style(page, '#none', 'outline-style')).toBe('none');
  });

  it('follows the control size around it', async () => {
    const { page } = await pages.open('segmented-control', desktop);
    expect((await box(page, '#range')).height).toBeLessThan((await box(page, '#priority')).height);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'segmented-control')).toEqual([]);
  });
});
