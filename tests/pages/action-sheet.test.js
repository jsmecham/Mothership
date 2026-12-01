import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** A phone where motion is reduced, so the panel is in place at once. */
const still = { ...phone, reducedMotion: /** @type {const} */ ('reduce') };

/** Whether an action sheet is showing. */
const open = (/** @type {import('playwright').Page} */ page, /** @type {string} */ id) =>
  page.locator(id).evaluate((sheet) => sheet.matches(':popover-open'));

describe('an action sheet', () => {
  it('opens beside the button that asked for it, beneath it and in line with it', async () => {
    const { page, problems } = await pages.open('action-sheet', still);
    expect(await style(page, '#draft', 'display')).toBe('none');
    await page.locator('#open').click();
    expect(await open(page, '#draft')).toBe(true);
    const button = await box(page, '#open');
    const sheet = await box(page, '#draft');
    expect(sheet.top).toBeGreaterThanOrEqual(button.bottom);
    expect(sheet.top - button.bottom).toBeLessThan(16);
    expect(Math.abs(sheet.left - button.left)).toBeLessThan(1);
    // A small panel, not the width of the window.
    expect(sheet.width).toBeLessThan(phone.viewport.width - 80);
    expect(problems).toEqual([]);
  });

  it('opens toward the middle from a button at the trailing edge, and upward from one at the bottom', async () => {
    const { page } = await pages.open('action-sheet', still);
    await page.locator('#open-end').click();
    const end = await box(page, '#open-end');
    const more = await box(page, '#more');
    // It stays in the window, on the button's side of it.
    expect(more.right).toBeLessThanOrEqual(phone.viewport.width);
    expect(more.right).toBeGreaterThan(end.left);
    expect(more.left).toBeGreaterThanOrEqual(0);
    expect(more.top).toBeGreaterThanOrEqual(end.bottom);
    await page.keyboard.press('Escape');

    await page.locator('#open-low').scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await page.locator('#open-low').click();
    const low = await box(page, '#open-low');
    const above = await box(page, '#low');
    expect(above.bottom).toBeLessThanOrEqual(low.top);
    expect(above.top).toBeGreaterThanOrEqual(0);
  });

  it('sets each choice on a capsule as wide as the panel, in the color of text', async () => {
    const { page } = await pages.open('action-sheet', still);
    await page.locator('#open').click();
    const sheet = await box(page, '#draft');
    const destroy = await box(page, '#delete');
    const save = await box(page, '#save');
    expect(destroy.bottom).toBeLessThan(save.top);
    expect(destroy.width).toBe(save.width);
    expect(destroy.left).toBeGreaterThan(sheet.left);
    expect(destroy.right).toBeLessThan(sheet.right);
    expect(save.height).toBeGreaterThanOrEqual(44);
    expect(Number.parseFloat(await style(page, '#save', 'border-radius'))).toBeGreaterThanOrEqual(
      22,
    );
    expect(await style(page, '#save', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
    // Words in the color of text; red is kept for the choice that destroys.
    expect(await style(page, '#save', 'color')).toBe(await style(page, 'h1', 'color'));
    expect(await style(page, '#delete', 'color')).not.toBe(await style(page, '#save', 'color'));
  });

  it('keeps a title and a line of text small, above the choices', async () => {
    const { page } = await pages.open('action-sheet', still);
    await page.locator('#open-end').click();
    expect(Number.parseFloat(await style(page, '#more-title', 'font-size'))).toBeLessThan(
      Number.parseFloat(await style(page, '#one', 'font-size')),
    );
    expect(await style(page, '#more-title', 'text-align')).toBe('center');
    expect((await box(page, '#more-text')).bottom).toBeLessThanOrEqual(
      (await box(page, '#one')).top,
    );
  });

  it('goes when a choice is made, and takes none by Escape or a tap outside it', async () => {
    const { page } = await pages.open('action-sheet', still);
    await page.locator('#open').click();
    await page.locator('#save').click();
    expect(await open(page, '#draft')).toBe(false);

    await page.locator('#open').click();
    await page.keyboard.press('Escape');
    expect(await open(page, '#draft')).toBe(false);

    await page.locator('#open').click();
    await page.mouse.click(300, 600);
    expect(await open(page, '#draft')).toBe(false);
  });

  it('opens and closes without JavaScript', async () => {
    const { page } = await pages.open('action-sheet', { ...still, javaScriptEnabled: false });
    await page.locator('#open').click();
    await expect.poll(() => open(page, '#draft')).toBe(true);
    await page.locator('#delete').click({ force: true });
    await expect.poll(() => open(page, '#draft')).toBe(false);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'action-sheet')).toEqual([]);
  });
});
