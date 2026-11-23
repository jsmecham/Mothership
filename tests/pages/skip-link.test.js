import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { overflowing, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('the skip link', () => {
  it('shows only to a keyboard, as the first stop', async () => {
    const { page, problems } = await pages.open('skip-link');
    const box = () =>
      page.evaluate(() => {
        const link = /** @type {Element} */ (document.querySelector('.skip-link'));
        const { width, height } = link.getBoundingClientRect();
        return { width, height, focused: document.activeElement === link };
      });
    expect(await box()).toEqual({ width: 1, height: 1, focused: false });

    await page.keyboard.press('Tab');
    const shown = await box();
    expect(shown.focused).toBe(true);
    expect(shown.width).toBeGreaterThan(44);
    expect(shown.height).toBeGreaterThanOrEqual(28);
    expect(problems).toEqual([]);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'skip-link')).toEqual([]);
  });
});
