import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a color well', () => {
  it('is a round well, as wide as it is tall', async () => {
    const { page, problems } = await pages.open('color-well');
    const well = await box(page, '#well');
    expect(well.width).toBe(well.height);
    expect(Number.parseFloat(await style(page, '#well', 'border-radius'))).toBeGreaterThanOrEqual(
      well.width / 2,
    );
    expect(await style(page, '#well', 'appearance')).toBe('none');
    expect(problems).toEqual([]);
  });

  it('sits at the trailing edge of a list row, inside the row', async () => {
    const { page } = await pages.open('color-well');
    const row = await box(page, '#row');
    const well = await box(page, '#in-row');
    expect(row.right - well.right).toBeLessThan(24);
    expect(row.height).toBe((await box(page, '#plain-row')).height);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'color-well')).toEqual([]);
  });
});
