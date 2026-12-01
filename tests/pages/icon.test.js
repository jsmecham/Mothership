import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, forced, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('an icon', () => {
  it('is as large as the text it sits with, and square', async () => {
    const { page, problems } = await pages.open('icon');
    const size = Number.parseFloat(await style(page, '#labelled', 'font-size'));
    const icon = await box(page, '#in-button');
    expect(icon.width).toBeCloseTo(size * 1.25, 0);
    expect(icon.height).toBe(icon.width);
    // Larger text takes a larger icon with it.
    const heading = Number.parseFloat(await style(page, '#heading', 'font-size'));
    expect(heading).toBeGreaterThan(size);
    expect((await box(page, '#in-heading')).width).toBeCloseTo(heading * 1.25, 0);
    expect(problems).toEqual([]);
  });

  it('takes the color of the text, unless it states a fill of its own', async () => {
    const { page } = await pages.open('icon');
    expect(await style(page, '#in-button', 'fill')).toBe(await style(page, '#labelled', 'color'));
    expect(await style(page, '#in-prose', 'fill')).toBe(await style(page, '#prose', 'color'));
    expect(await style(page, '#stroked', 'fill')).toBe('none');
    expect(await style(page, '#stroked', 'stroke')).toBe(await style(page, '#prose', 'color'));
  });

  it('sits before the label of a button, in the middle of its line', async () => {
    const { page } = await pages.open('icon');
    const icon = await box(page, '#in-button');
    const label = await box(page, '#labelled', { text: true });
    const button = await box(page, '#labelled');
    expect(icon.left).toBeGreaterThan(button.left);
    expect(Math.abs(icon.top + icon.height / 2 - (button.top + button.height / 2))).toBeLessThan(1);
    expect(label.right).toBeLessThan(button.right);
  });

  it('sits on the line of the words it is set among', async () => {
    const { page } = await pages.open('icon');
    const icon = await box(page, '#in-prose');
    const line = await box(page, '#prose', { text: true });
    expect(icon.top).toBeGreaterThanOrEqual(line.top);
    expect(icon.bottom).toBeLessThanOrEqual(line.bottom);
    expect(line.height).toBeLessThan(
      2 * Number.parseFloat(await style(page, '#prose', 'font-size')),
    );
  });

  it('follows the size a part of the page asks for', async () => {
    const { page } = await pages.open('icon');
    await page.locator('#sized').evaluate((part) => part.style.setProperty('--icon-size', '2rem'));
    const root = Number.parseFloat(await style(page, 'html', 'font-size'));
    expect((await box(page, '#in-sized')).width).toBeCloseTo(2 * root, 0);
  });

  it('takes the color of its row under forced colors, not the accent', async () => {
    const { page } = await pages.open('icon', forced);
    expect(await style(page, '#in-row', 'fill')).toBe(await style(page, '#row-text', 'color'));
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'icon')).toEqual([]);
  });
});

describe('an icon that opens a row of a list', () => {
  it('is in the accent, with the text of the row beside it', async () => {
    const { page } = await pages.open('icon');
    expect(await style(page, '#in-row', 'fill')).toBe(await style(page, '#in-row', 'color'));
    expect(await style(page, '#in-row', 'fill')).not.toBe(await style(page, '#row-text', 'color'));
    for (const [icon, text] of [
      ['#in-row', '#row-text'],
      ['#in-link', '#link-text'],
      ['#label-row svg', '#label-text'],
    ]) {
      const mark = await box(page, icon);
      const words = await box(page, text);
      expect(words.left - mark.right, text).toBeGreaterThan(4);
      expect(words.left - mark.right, text).toBeLessThan(20);
    }
  });

  it('leaves whatever closes the row at its trailing edge', async () => {
    const { page } = await pages.open('icon');
    const row = await box(page, '#plain-row');
    expect(row.right - (await box(page, '#row-detail')).right).toBeLessThan(20);
    expect(row.right - (await box(page, '#switch')).right).toBeLessThan(20);
  });

  it('starts the separator above the row at its text', async () => {
    const { page } = await pages.open('icon');
    const start = (/** @type {string} */ selector) =>
      page.locator(selector).evaluate((row) => {
        const side = getComputedStyle(row, '::before').insetInlineStart;
        return Number.parseFloat(side);
      });
    const text = await box(page, '#link-text');
    const row = await box(page, '#plain-row');
    expect(await start('#rows > li:nth-child(2)')).toBeCloseTo(text.left - row.left, 0);
    // A row with no icon keeps its separator at the row's own margin.
    expect(await start('#bare-row')).toBeLessThan(text.left - row.left - 10);
  });
});
