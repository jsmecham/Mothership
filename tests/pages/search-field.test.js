import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a search field', () => {
  it('is a text field shaped as a capsule', async () => {
    const { page, problems } = await pages.open('search-field');
    const search = await box(page, '#search');
    const text = await box(page, '#text');
    expect(search.height).toBe(text.height);
    expect(search.width).toBe(text.width);
    expect(parseFloat(await style(page, '#search', 'border-radius'))).toBeGreaterThanOrEqual(
      search.height / 2,
    );
    expect(await style(page, '#search', 'background-color')).toBe(
      await style(page, '#text', 'background-color'),
    );
    expect(problems).toEqual([]);
  });

  it('draws a magnifying glass before its text, on the leading edge', async () => {
    const { page } = await pages.open('search-field');
    expect(await style(page, '#search', 'background-image')).toContain('radial-gradient');
    expect(await style(page, '#text', 'background-image')).toBe('none');
    const room = parseFloat(await style(page, '#search', 'padding-left'));
    expect(room).toBeGreaterThan(parseFloat(await style(page, '#text', 'padding-left')) + 16);
    expect(parseFloat(await style(page, '#mirrored', 'padding-right'))).toBe(room);
    // Mirrored, the glass is measured from the other edge.
    expect(await style(page, '#mirrored', 'background-position')).toContain('calc(100% - ');
    expect(await style(page, '#search', 'background-position')).not.toContain('100%');
  });

  it('never sets its text below 16px', async () => {
    const { page } = await pages.open('search-field');
    expect(parseFloat(await style(page, '#search', 'font-size'))).toBeGreaterThanOrEqual(16);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'search-field')).toEqual([]);
  });
});
