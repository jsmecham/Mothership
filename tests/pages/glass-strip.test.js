import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, forced, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a glass strip', () => {
  it('is a band of glass with round ends', async () => {
    const { page, problems } = await pages.open('glass-strip');
    const strip = await box(page, '#strip');
    expect(
      Number.parseFloat(await style(page, '#strip', 'border-top-left-radius')),
    ).toBeGreaterThanOrEqual(strip.height / 2);
    expect(await style(page, '#strip', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, '#strip', 'backdrop-filter')).not.toBe('none');
    expect(problems).toEqual([]);
  });

  it('sets its leading control in by as much as above and below it, and its end children at its end', async () => {
    const { page } = await pages.open('glass-strip', phone);
    const strip = await box(page, '#strip');
    const play = await box(page, '#play');
    const time = await box(page, '#time');
    const inset = play.left - strip.left;
    expect(Math.abs(play.top - strip.top - inset)).toBeLessThan(1);
    expect(Math.abs(strip.bottom - play.bottom - inset)).toBeLessThan(1);
    // The title follows the control, and the time stands a padding from the end.
    expect((await box(page, '#title')).left).toBeGreaterThan(play.right);
    expect(strip.right - time.right).toBeGreaterThan(inset);
    expect(time.left).toBeGreaterThan((await box(page, '#title')).right);
  });

  it('wraps what follows its control, and keeps its control and its end children whole', async () => {
    const { page } = await pages.open('glass-strip', phone);
    const line = Number.parseFloat(await style(page, '#left', 'line-height'));
    for (const id of ['#pause', '#left']) {
      expect(
        await page.locator(id).evaluate((element) => element.getClientRects().length),
        id,
      ).toBe(1);
    }
    expect((await box(page, '#left')).height).toBeLessThan(line * 1.5);
    expect(
      await page.locator('#pause').evaluate((button) => button.scrollWidth <= button.clientWidth),
    ).toBe(true);
    expect((await box(page, '#long-title')).height).toBeGreaterThan(line * 1.5);
  });

  it('takes its height, inset, gap and end padding from properties of its own', async () => {
    const { page } = await pages.open('glass-strip', phone);
    await page.evaluate(() => {
      const strip = /** @type {HTMLElement} */ (document.getElementById('strip'));
      strip.style.setProperty('--glass-strip-height', '80px');
      strip.style.setProperty('--glass-strip-inset', '10px');
      strip.style.setProperty('--glass-strip-padding-end', '40px');
    });
    const strip = await box(page, '#strip');
    expect(strip.height).toBe(80);
    expect((await box(page, '#play')).left - strip.left).toBe(10);
    expect(strip.right - (await box(page, '#time')).right).toBe(40);
  });

  it('keeps an edge under forced colors', async () => {
    const { page } = await pages.open('glass-strip', forced);
    expect(await style(page, '#strip', 'border-top-style')).toBe('solid');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'glass-strip')).toEqual([]);
  });
});
