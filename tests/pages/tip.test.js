import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  box,
  desktop,
  illegibleOverAnyPage,
  overflowing,
  phone,
  startPages,
  style,
} from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** Motion reduced, so a tip is in place at once. */
const still = /** @type {const} */ ({ reducedMotion: 'reduce' });

/**
 * Whether a popover is showing.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
const open = (page, id) =>
  page.locator(`#${id}`).evaluate((popover) => popover.matches(':popover-open'));

/**
 * Open the tip about sorting from its control, as a page does.
 *
 * @param {import('playwright').Page} page
 */
const showTip = (page) =>
  page.evaluate(() => {
    const tip = /** @type {HTMLElement} */ (document.getElementById('sort-tip'));
    tip.showPopover({ source: /** @type {HTMLElement} */ (document.getElementById('sort')) });
  });

describe('a tip', () => {
  it('sets its symbol beside its title, its words beneath, and its close button at the end', async () => {
    const { page, problems } = await pages.open('tip', { ...phone, ...still });
    const tip = await box(page, '#inline');
    const icon = await box(page, '#inline .icon');
    const title = await box(page, '#inline-title');
    const words = await box(page, '#inline-words');
    const close = await box(page, '#inline-close');
    expect(icon.right).toBeLessThan(title.left);
    expect(icon.top).toBeLessThan(title.bottom);
    expect(words.left).toBe(title.left);
    expect(words.top).toBeGreaterThanOrEqual(title.bottom);
    expect(close.left).toBeGreaterThan(title.right);
    expect(close.right).toBeLessThanOrEqual(tip.right);
    expect(close.top).toBeLessThanOrEqual(title.top);
    expect(close.width).toBeGreaterThanOrEqual(44);
    // The symbol is larger than the words beside it.
    expect(icon.height).toBeGreaterThan(title.height);
    expect(problems).toEqual([]);
  });

  it('starts its words at its edge where it has no symbol', async () => {
    const { page } = await pages.open('tip', { ...phone, ...still });
    const tip = await box(page, '#plain-tip');
    const title = await box(page, '#plain-tip strong');
    const icon = await box(page, '#inline .icon');
    const inline = await box(page, '#inline');
    expect(title.left - tip.left).toBeCloseTo(icon.left - inline.left, 0);
  });

  it('opens beneath its control as a page asks, centered on it, and leaves a menu open', async () => {
    const { page, problems } = await pages.open('tip', { ...desktop, ...still });
    await page.locator('#more').click();
    expect(await open(page, 'more-menu')).toBe(true);
    await showTip(page);
    expect(await open(page, 'sort-tip')).toBe(true);
    expect(await open(page, 'more-menu')).toBe(true);
    const control = await box(page, '#sort');
    const tip = await box(page, '#sort-tip');
    expect(tip.top).toBeGreaterThanOrEqual(control.bottom);
    expect(tip.top - control.bottom).toBeLessThan(16);
    expect(tip.left + tip.width / 2).toBeCloseTo(control.left + control.width / 2, 0);
    expect(problems).toEqual([]);
  });

  it('keeps inside a narrow window', async () => {
    const { page } = await pages.open('tip', { ...phone, ...still });
    await showTip(page);
    const tip = await box(page, '#sort-tip');
    expect(tip.left).toBeGreaterThanOrEqual(8);
    expect(tip.right).toBeLessThanOrEqual(phone.viewport.width - 8);
  });

  it('is put away by its close button without JavaScript', async () => {
    const { page } = await pages.open('tip', {
      ...desktop,
      ...still,
      javaScriptEnabled: false,
    });
    await showTip(page);
    expect(await open(page, 'sort-tip')).toBe(true);
    await page.locator('#sort-tip-close').click();
    expect(await open(page, 'sort-tip')).toBe(false);
    await expect.poll(() => style(page, '#sort-tip', 'display')).toBe('none');
  });

  it.each(
    /** @type {const} */ (['light', 'dark']).flatMap((scheme) =>
      /** @type {const} */ (['no-preference', 'more']).map(
        (contrast) => /** @type {const} */ ([scheme, contrast]),
      ),
    ),
  )(
    'keeps its words legible over any page beneath it, %s with %s contrast',
    async (scheme, contrast) => {
      const { page } = await pages.open('tip', {
        ...desktop,
        ...still,
        colorScheme: scheme,
        contrast,
      });
      await showTip(page);
      expect(await illegibleOverAnyPage(page, '#sort-tip')).toEqual([]);
    },
  );

  it('shows its edge where a boundary must be seen', async () => {
    const { page } = await pages.open('tip', { ...phone, ...still });
    expect(await style(page, '#inline', 'border-top-style')).toBe('none');
    const more = await pages.open('tip', { ...phone, ...still, contrast: 'more' });
    expect(await style(more.page, '#inline', 'border-top-style')).toBe('solid');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'tip')).toEqual([]);
  });
});
