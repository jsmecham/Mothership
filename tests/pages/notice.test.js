import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a notice', () => {
  it('is a tinted surface as wide as its place, with its title above its words', async () => {
    const { page, problems } = await pages.open('notice');
    const notice = await box(page, '#plain');
    expect(notice.width).toBe(390 - 2 * notice.left);
    expect(await style(page, '#plain', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
    expect(Number.parseFloat(await style(page, '#plain', 'border-radius'))).toBeGreaterThan(8);
    const title = await box(page, '#title');
    const words = await box(page, '#words');
    expect(words.top).toBeGreaterThanOrEqual(title.bottom);
    expect(title.left).toBe(words.left);
    expect(await style(page, '#title', 'font-weight')).toBe('600');
    expect(problems).toEqual([]);
  });

  it('is tinted with the nearest accent, and with red for what has gone wrong', async () => {
    const { page } = await pages.open('notice');
    const tints = await Promise.all(
      ['#plain', '#wrong', '#tinted'].map((notice) => style(page, notice, 'background-color')),
    );
    expect(new Set(tints).size).toBe(3);
  });

  it('shows its edge where a boundary must be seen', async () => {
    const { page } = await pages.open('notice', { contrast: 'more' });
    expect(Number.parseFloat(await style(page, '#plain', 'border-top-width'))).toBe(1);
    const usual = await pages.open('notice');
    expect(Number.parseFloat(await style(usual.page, '#plain', 'border-top-width'))).toBe(0);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'notice')).toEqual([]);
  });
});
