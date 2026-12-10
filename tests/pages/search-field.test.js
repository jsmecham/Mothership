import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, forced, overflowing, startPages, style } from '#support/pages.js';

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
    expect(Number.parseFloat(await style(page, '#search', 'border-radius'))).toBeGreaterThanOrEqual(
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
    const room = Number.parseFloat(await style(page, '#search', 'padding-left'));
    expect(room).toBeGreaterThan(
      Number.parseFloat(await style(page, '#text', 'padding-left')) + 16,
    );
    expect(Number.parseFloat(await style(page, '#mirrored', 'padding-right'))).toBe(room);
    // Mirrored, the glass is measured from the other edge.
    expect(await style(page, '#mirrored', 'background-position')).toContain('calc(100% - ');
    expect(await style(page, '#search', 'background-position')).not.toContain('100%');
  });

  it('rests on glass in a toolbar, beside a pop-up button that does the same', async () => {
    const { page } = await pages.open('search-field');
    for (const control of ['#in-toolbar', '#scope']) {
      expect(await style(page, control, 'backdrop-filter')).not.toBe('none');
      expect(await style(page, control, 'background-color')).not.toBe(
        await style(page, '#search', 'background-color'),
      );
      expect((await box(page, control)).height).toBe(44);
    }
    expect(await style(page, '#search', 'backdrop-filter')).toBe('none');
    // On glass the magnifying glass is as dark as the text.
    expect(await style(page, '#in-toolbar', '--search-field-glyph')).toBe(
      await style(page, 'body', '--label'),
    );
    expect(await style(page, '#search', '--search-field-glyph')).not.toBe(
      await style(page, 'body', '--label'),
    );
    // The field takes the room the pop-up button leaves.
    const field = await box(page, '#in-toolbar');
    const scope = await box(page, '#scope');
    expect(field.width).toBeGreaterThan(scope.width);
    expect(field.right).toBeLessThanOrEqual(scope.left);
  });

  it('never sets its text below 16px', async () => {
    const { page } = await pages.open('search-field');
    expect(Number.parseFloat(await style(page, '#search', 'font-size'))).toBeGreaterThanOrEqual(16);
  });

  it('keeps its magnifying glass under forced colors, in the colors of a field', async () => {
    const { page } = await pages.open('search-field', forced);
    expect(await style(page, '#search', 'forced-color-adjust')).toBe('none');
    expect(await style(page, '#search', 'background-image')).not.toBe('none');
    // A field that draws nothing of its own is left to the browser.
    expect(await style(page, '#text', 'forced-color-adjust')).toBe('auto');
    expect(await style(page, '#search', 'color')).toBe(await style(page, '#text', 'color'));
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'search-field')).toEqual([]);
  });
});
