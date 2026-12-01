import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('the document base', () => {
  it('sets body text at 17px at the default text size, in the label color', async () => {
    const { page, problems } = await pages.open('base', { ...desktop, colorScheme: 'light' });
    expect(await style(page, 'body', 'font-size')).toBe('17px');
    expect(await style(page, 'body', 'color')).toBe('rgb(29, 29, 31)');
    expect(problems).toEqual([]);
  });

  it('sets a heading above the text it introduces', async () => {
    const { page } = await pages.open('base');
    const size = async (/** @type {string} */ selector) =>
      Number.parseFloat(await style(page, selector, 'font-size'));
    expect(await size('h1')).toBeGreaterThan(await size('h2'));
    expect(await size('h2')).toBeGreaterThan(await size('p'));
  });

  it('sets the link to the current page apart from other links', async () => {
    const { page } = await pages.open('base');
    const [here, there] = await page.evaluate(() =>
      ['here', 'there'].map((id) => {
        const style = getComputedStyle(/** @type {Element} */ (document.getElementById(id)));
        return { color: style.color, weight: style.fontWeight };
      }),
    );
    expect(here.weight).toBe('600');
    expect(here.color).not.toBe(there.color);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'base')).toEqual([]);
  });
});
