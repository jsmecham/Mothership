import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('the page container', () => {
  it('centers the page in a column no wider than reads well', async () => {
    const { page, problems } = await pages.open('layout', {
      viewport: { width: 1280, height: 800 },
    });
    const main = await box(page, 'main');
    expect(main.width).toBe(44 * 17);
    expect(main.left).toBeCloseTo(1280 - main.right, 0);
    expect(problems).toEqual([]);
  });
});

describe('a stack', () => {
  it('spaces its children apart, and pulls a heading toward what it introduces', async () => {
    const { page } = await pages.open('layout');
    const [heading, first, second] = await Promise.all(
      ['#heading', '#first', '#second'].map((selector) => box(page, selector)),
    );
    const between = second.top - first.bottom;
    expect(between).toBeGreaterThan(0);
    expect(first.top - heading.bottom).toBeGreaterThan(0);
    expect(first.top - heading.bottom).toBeLessThan(between);
  });

  it('keeps a child as wide as the stack, however wide its content', async () => {
    const { page } = await pages.open('layout');
    expect((await box(page, '#wide')).width).toBe((await box(page, '#stack')).width);
  });

  it('stays hidden when it is hidden', async () => {
    const { page } = await pages.open('layout');
    expect(await style(page, '#hidden', 'display')).toBe('none');
  });
});

describe('a row', () => {
  it('sets its children side by side, and wraps those that do not fit', async () => {
    const { page } = await pages.open('layout');
    const tops = await page.evaluate(() =>
      [...document.querySelectorAll('#row > *')].map((child) => child.getBoundingClientRect().top),
    );
    expect(tops[1]).toBe(tops[0]);
    expect(Number(tops.at(-1))).toBeGreaterThan(tops[0]);
  });
});

describe('a grid', () => {
  /** @param {import('playwright').BrowserContextOptions} [options] */
  const columns = async (options) => {
    const { page } = await pages.open('layout', options);
    return page.evaluate(() => {
      const cells = [...document.querySelectorAll('#grid > *')].map((cell) =>
        cell.getBoundingClientRect(),
      );
      return {
        count: new Set(cells.map((cell) => cell.left)).size,
        widths: new Set(cells.map((cell) => Math.round(cell.width))).size,
      };
    });
  };

  it('holds one column where only one fits', async () => {
    expect(await columns()).toEqual({ count: 1, widths: 1 });
  });

  it('holds as many equal columns as fit', async () => {
    expect(await columns(desktop)).toEqual({ count: 2, widths: 1 });
  });
});

describe('layout', () => {
  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'layout')).toEqual([]);
  });
});
