import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a picker', () => {
  it('is a field like a text field', async () => {
    const { page, problems } = await pages.open('picker');
    expect(await style(page, '#due', 'background-color')).toBe(
      await style(page, '#text', 'background-color'),
    );
    expect((await box(page, '#due')).height).toBe((await box(page, '#text')).height);
    expect(Number.parseFloat(await style(page, '#due', 'font-size'))).toBeGreaterThanOrEqual(16);
    expect(problems).toEqual([]);
  });

  it('sits at the trailing edge of a list row, inside the row', async () => {
    const { page } = await pages.open('picker');
    const row = await box(page, '#row');
    const picker = await box(page, '#time');
    expect(row.right - picker.right).toBeLessThan(24);
    expect(picker.width).toBeLessThan(row.width / 2);
    // A capsule with room above and below it, in a row no taller for it.
    expect(picker.top - row.top).toBeGreaterThanOrEqual(7);
    expect(row.bottom - picker.bottom).toBeGreaterThanOrEqual(7);
    expect(row.height).toBe((await box(page, '#plain-row')).height);
    expect(Number.parseFloat(await style(page, '#time', 'border-radius'))).toBeGreaterThanOrEqual(
      picker.height / 2,
    );
  });

  it('keeps a date and a time together at the trailing edge of one row', async () => {
    const { page } = await pages.open('picker', { viewport: { width: 768, height: 800 } });
    const row = await box(page, '#pair-row');
    const date = await box(page, '#pair-date');
    const time = await box(page, '#pair-time');
    expect(row.right - time.right).toBeLessThan(24);
    expect(time.left - date.right).toBeLessThan(16);
    expect(date.top).toBe(time.top);
    expect(row.height).toBe((await box(page, '#row')).height);
  });

  it('keeps the name leading and the pickers trailing where a pair wraps', async () => {
    const { page } = await pages.open('picker', { viewport: { width: 320, height: 800 } });
    const row = await box(page, '#pair-row');
    const name = await box(page, '#pair-row span');
    const date = await box(page, '#pair-date');
    const time = await box(page, '#pair-time');
    expect(name.left - row.left).toBeLessThan(24);
    expect(row.right - date.right).toBeLessThan(24);
    expect(row.right - time.right).toBeLessThan(24);
    // Lines of pickers do not touch.
    expect(time.top - date.bottom).toBeGreaterThanOrEqual(4);
  });

  it('goes beneath its label where a row has no room for both', async () => {
    const { page } = await pages.open('picker', { viewport: { width: 320, height: 800 } });
    const row = await box(page, '#both-row');
    const picker = await box(page, '#both');
    expect(picker.right).toBeLessThanOrEqual(row.right);
    expect(picker.top).toBeGreaterThan(row.top + 24);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'picker')).toEqual([]);
  });
});
