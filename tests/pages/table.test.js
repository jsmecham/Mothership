import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a table', () => {
  it('sets numbers at the trailing edge of their column, under its heading', async () => {
    const { page, problems } = await pages.open('table', { viewport: { width: 768, height: 800 } });
    const size = await box(page, '#size', { text: true });
    const sum = await box(page, '#sum', { text: true });
    const head = await box(page, '#size-head', { text: true });
    expect(size.right).toBeCloseTo(sum.right, 0);
    expect(head.right).toBeCloseTo(size.right, 0);
    expect(await style(page, '#name', 'text-align')).toBe('start');
    expect(problems).toEqual([]);
  });

  it('reads the cell that names a row as it reads the others, and sets a footer apart', async () => {
    const { page } = await pages.open('table');
    expect(await style(page, '#name', 'font-weight')).toBe('400');
    expect(await style(page, '#name-head', 'font-weight')).toBe('600');
    expect(await style(page, '#total', 'font-weight')).toBe('600');
    expect(Number.parseFloat(await style(page, '#sum', 'border-top-width'))).toBeGreaterThan(0);
  });

  it('draws a line under every row but the last of the table', async () => {
    const { page } = await pages.open('table');
    expect(Number.parseFloat(await style(page, '#size', 'border-bottom-width'))).toBeGreaterThan(0);
    expect(Number.parseFloat(await style(page, '#sum', 'border-bottom-width'))).toBe(0);
  });

  it('scrolls inside its figure where it is too wide, and the page keeps its width', async () => {
    const { page } = await pages.open('table', { viewport: { width: 320, height: 800 } });
    const scrolls = await page.evaluate(() => {
      const figure = /** @type {HTMLElement} */ (document.getElementById('figure'));
      return {
        figure: figure.scrollWidth > figure.clientWidth,
        page: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    expect(scrolls).toEqual({ figure: true, page: false });
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'table')).toEqual([]);
  });
});
