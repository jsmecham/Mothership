import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, forced, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** Motion reduced, so a tooltip is in place at once. */
const still = /** @type {const} */ ({ reducedMotion: 'reduce' });

/**
 * Whether a tooltip is showing.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
const open = (page, id) =>
  page.locator(`#${id}`).evaluate((tooltip) => tooltip.matches(':popover-open'));

/** @param {number} milliseconds */
const pause = (milliseconds) =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

describe('a tooltip', () => {
  it('shows beneath its control a moment after a pointer rests on it, centered on it', async () => {
    const { page, problems } = await pages.open('tooltip', { ...desktop, ...still });
    await page.locator('#sort').hover();
    expect(await open(page, 'sort-tooltip')).toBe(false);
    await expect.poll(() => open(page, 'sort-tooltip')).toBe(true);
    const control = await box(page, '#sort');
    const tooltip = await box(page, '#sort-tooltip');
    expect(tooltip.top).toBeGreaterThanOrEqual(control.bottom);
    expect(tooltip.top - control.bottom).toBeLessThan(12);
    expect(tooltip.left + tooltip.width / 2).toBeCloseTo(control.left + control.width / 2, 0);
    // A pointer passes through it to what it covers.
    expect(await style(page, '#sort-tooltip', 'pointer-events')).toBe('none');
    expect(problems).toEqual([]);
  });

  it('goes a moment after the pointer leaves, and gives way at once to the next', async () => {
    const { page } = await pages.open('tooltip', { ...desktop, ...still });
    await page.locator('#sort').hover();
    await expect.poll(() => open(page, 'sort-tooltip')).toBe(true);
    await page.locator('#share').hover();
    await pause(100);
    expect(await open(page, 'share-tooltip')).toBe(true);
    expect(await open(page, 'sort-tooltip')).toBe(false);
    await page.mouse.move(500, 700);
    expect(await open(page, 'share-tooltip')).toBe(true);
    await expect.poll(() => open(page, 'share-tooltip')).toBe(false);
  });

  it('shows at once for the keyboard, and goes with the focus', async () => {
    const { page } = await pages.open('tooltip', { ...desktop, ...still });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('sort');
    expect(await open(page, 'sort-tooltip')).toBe(true);
    await page.keyboard.press('Tab');
    expect(await open(page, 'sort-tooltip')).toBe(false);
  });

  it('goes with Escape or a press', async () => {
    const { page } = await pages.open('tooltip', { ...desktop, ...still });
    await page.locator('#sort').hover();
    await expect.poll(() => open(page, 'sort-tooltip')).toBe(true);
    await page.keyboard.press('Escape');
    expect(await open(page, 'sort-tooltip')).toBe(false);

    await page.locator('#share').hover();
    await expect.poll(() => open(page, 'share-tooltip')).toBe(true);
    await page.mouse.down();
    expect(await open(page, 'share-tooltip')).toBe(false);
    await page.mouse.up();
  });

  it('never shows under a finger, for a control turned off, or without JavaScript', async () => {
    const touch = await pages.open('tooltip', { ...phone, ...still });
    await touch.page.locator('#sort').tap();
    await pause(700);
    expect(await open(touch.page, 'sort-tooltip')).toBe(false);

    const { page } = await pages.open('tooltip', { ...desktop, ...still });
    await page.locator('#print').hover({ force: true });
    await pause(700);
    expect(await open(page, 'print-tooltip')).toBe(false);

    const without = await pages.open('tooltip', {
      ...desktop,
      ...still,
      javaScriptEnabled: false,
    });
    await without.page.locator('#sort').hover();
    await pause(700);
    expect(await style(without.page, '#sort-tooltip', 'display')).toBe('none');
  });

  it('stands above its control where there is no room beneath', async () => {
    const { page } = await pages.open('tooltip', {
      viewport: { width: 1100, height: 400 },
      ...still,
    });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.locator('#clear').hover();
    await expect.poll(() => open(page, 'clear-tooltip')).toBe(true);
    const control = await box(page, '#clear');
    const tooltip = await box(page, '#clear-tooltip');
    expect(tooltip.bottom).toBeLessThanOrEqual(control.top);
    expect(control.top - tooltip.bottom).toBeLessThan(12);
  });

  it('keeps inside the window beside a control at its edge', async () => {
    const { page } = await pages.open('tooltip', { ...desktop, ...still });
    await page.locator('#share').hover();
    await expect.poll(() => open(page, 'share-tooltip')).toBe(true);
    const tooltip = await box(page, '#share-tooltip');
    expect(tooltip.right).toBeLessThanOrEqual(desktop.viewport.width - 8);
    expect(tooltip.left).toBeGreaterThan(0);
  });

  it('keeps to the length of a line of about 60 to 75 characters', async () => {
    const { page } = await pages.open('tooltip', { ...desktop, ...still });
    await page.locator('#clear').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect.poll(() => open(page, 'clear-tooltip')).toBe(true);
    const tooltip = await box(page, '#clear-tooltip');
    const size = Number.parseFloat(await style(page, '#clear-tooltip', 'font-size'));
    expect(tooltip.width / size).toBeGreaterThan(15);
    expect(tooltip.width / size).toBeLessThan(24);
    expect(tooltip.height).toBeGreaterThan(1.5 * size);
  });

  it('is read out with its control whether it shows or not', async () => {
    const { page } = await pages.open('tooltip', { ...desktop, ...still });
    const session = await page.context().newCDPSession(page);
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const sort = nodes.find((node) => node.role?.value === 'button' && node.name?.value === 'Sort');
    expect(sort?.description?.value).toBe('Order reminders by due date');
  });

  it('keeps its edge under forced colors', async () => {
    const { page } = await pages.open('tooltip', { ...forced, ...still });
    await page.locator('#rename').focus();
    await page.keyboard.press('Shift+Tab');
    expect(await open(page, 'sort-tooltip')).toBe(true);
    expect(await style(page, '#sort-tooltip', 'border-top-color')).toBe(
      await style(page, '#sort-tooltip', 'color'),
    );
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'tooltip')).toEqual([]);
  });
});
