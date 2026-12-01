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

/** Motion reduced, so the panel is in place at once. */
const still = /** @type {const} */ ({ reducedMotion: 'reduce' });

/** Whether the popover is showing. */
const open = (/** @type {import('playwright').Page} */ page) =>
  page.locator('#details').evaluate((panel) => panel.matches(':popover-open'));

/** The color laid over the page behind the popover. */
const backdrop = (/** @type {import('playwright').Page} */ page) =>
  page
    .locator('#details')
    .evaluate((panel) => getComputedStyle(panel, '::backdrop').backgroundColor);

describe('a popover', () => {
  it('opens beside its button in a wide window, within the window', async () => {
    const { page, problems } = await pages.open('popover', { ...desktop, ...still });
    await page.locator('#open').click();
    expect(await open(page)).toBe(true);
    const button = await box(page, '#open');
    const panel = await box(page, '#details');
    expect(panel.top).toBeGreaterThanOrEqual(button.bottom);
    expect(panel.top - button.bottom).toBeLessThan(16);
    expect(panel.right).toBeLessThanOrEqual(desktop.viewport.width);
    expect(panel.left).toBeLessThan(button.left);
    expect(panel.width).toBeGreaterThan(300);
    expect(panel.width).toBeLessThan(420);
    // The page stays in reach beside it.
    expect(await backdrop(page)).toBe('rgba(0, 0, 0, 0)');
    expect(problems).toEqual([]);
  });

  it('is a sheet at the bottom edge of a narrow window, over a dimmed page', async () => {
    const { page } = await pages.open('popover', { ...phone, ...still });
    await page.locator('#open').click();
    const panel = await box(page, '#details');
    expect(panel.left).toBeGreaterThan(0);
    expect(panel.left).toBeLessThan(16);
    expect(phone.viewport.width - panel.right).toBe(panel.left);
    expect(phone.viewport.height - panel.bottom).toBeLessThan(16);
    expect(phone.viewport.height - panel.bottom).toBeGreaterThan(0);
    await expect.poll(() => backdrop(page)).not.toBe('rgba(0, 0, 0, 0)');
  });

  it.each(
    /** @type {const} */ (['light', 'dark']).flatMap((scheme) =>
      /** @type {const} */ (['no-preference', 'more']).map(
        (contrast) => /** @type {const} */ ([scheme, contrast]),
      ),
    ),
  )(
    'keeps its words legible over any page beneath it where it is a sheet, %s with %s contrast',
    async (scheme, contrast) => {
      const { page } = await pages.open('popover', {
        ...phone,
        ...still,
        colorScheme: scheme,
        contrast,
      });
      await page.locator('#open').click();
      expect(await illegibleOverAnyPage(page, '#details')).toEqual([]);
    },
  );

  it('rises from beneath the window where it is a sheet, and holds still where motion is reduced', async () => {
    const { page } = await pages.open('popover', phone);
    expect(await style(page, '#details', 'transition-property')).toContain('translate');
    const reduced = await pages.open('popover', { ...phone, ...still });
    expect(await style(reduced.page, '#details', 'transition-property')).not.toContain('translate');
  });

  it('keeps its content off its edge, a list within it on a surface of its own', async () => {
    const { page } = await pages.open('popover', { ...desktop, ...still });
    await page.locator('#open').click();
    const panel = await box(page, '#details');
    const title = await box(page, '#details-title');
    const list = await box(page, '#settings');
    expect(title.top - panel.top).toBeGreaterThanOrEqual(12);
    expect(list.left - panel.left).toBeGreaterThanOrEqual(12);
    expect(panel.bottom - (await box(page, '#note')).bottom).toBeGreaterThanOrEqual(12);
    expect(await style(page, '#settings', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('keeps a control within it at work, and goes by Escape or a tap outside it', async () => {
    const { page } = await pages.open('popover', { ...desktop, ...still });
    await page.locator('#open').click();
    await page.locator('#completed').click();
    expect(await open(page)).toBe(true);
    expect(await page.locator('#completed').isChecked()).toBe(false);
    await page.keyboard.press('Escape');
    expect(await open(page)).toBe(false);
    // Put away, it takes no room on the page, whatever lays it out while open.
    await expect.poll(() => page.locator('#details').isVisible()).toBe(false);

    await page.locator('#open').click();
    await page.mouse.click(40, 600);
    expect(await open(page)).toBe(false);
  });

  it('opens and closes without JavaScript', async () => {
    const { page } = await pages.open('popover', {
      ...desktop,
      ...still,
      javaScriptEnabled: false,
    });
    await page.locator('#open').click();
    expect(await open(page)).toBe(true);
    await page.locator('#open').click();
    await expect.poll(() => open(page)).toBe(false);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'popover')).toEqual([]);
  });
});
