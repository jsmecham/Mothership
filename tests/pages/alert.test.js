import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  box,
  forced,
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

/** A phone where motion is reduced, so an alert is in place at once. */
const still = { ...phone, reducedMotion: /** @type {const} */ ('reduce') };

/** Whether an alert is open, and what it closed with. */
const state = (/** @type {import('playwright').Page} */ page, /** @type {string} */ id) =>
  page.locator(id).evaluate((alert) => {
    const dialog = /** @type {HTMLDialogElement} */ (alert);
    return { open: dialog.open, modal: dialog.matches(':modal'), value: dialog.returnValue };
  });

describe('an alert', () => {
  it('opens from a button, in the middle of the window, over a page that holds still', async () => {
    const { page, problems } = await pages.open('alert', still);
    await page.locator('#open').click();
    expect(await state(page, '#delete')).toMatchObject({ open: true, modal: true });
    const alert = await box(page, '#delete');
    const { width, height } = phone.viewport;
    expect(Math.abs(alert.left + alert.width / 2 - width / 2)).toBeLessThan(1);
    expect(Math.abs(alert.top + alert.height / 2 - height / 2)).toBeLessThan(1);
    expect(alert.width).toBeLessThanOrEqual(340);
    expect(await style(page, 'html', 'overflow')).toContain('hidden');
    expect(problems).toEqual([]);
  });

  it('puts focus on its title, so no button is chosen by a stray Return', async () => {
    const { page } = await pages.open('alert', still);
    await page.locator('#open').click();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('delete-title');
    expect(await style(page, '#delete-title', 'outline-style')).toBe('none');
  });

  it('sets two buttons in a row, Cancel leading and the other trailing', async () => {
    const { page } = await pages.open('alert', still);
    await page.locator('#open').click();
    const cancel = await box(page, '#cancel');
    const confirm = await box(page, '#confirm');
    expect(cancel.top).toBe(confirm.top);
    expect(cancel.right).toBeLessThanOrEqual(confirm.left);
    expect(Math.abs(cancel.width - confirm.width)).toBeLessThan(1);
    expect(cancel.height).toBeGreaterThanOrEqual(44);
    // A button's words are in the color of text, and the one that destroys is marked.
    expect(await style(page, '#cancel', 'color')).toBe(await style(page, '#delete-title', 'color'));
    expect(await style(page, '#confirm', 'color')).not.toBe(await style(page, '#cancel', 'color'));
    // The buttons reach nearer the edge of the alert than its words do.
    expect(cancel.left).toBeLessThan((await box(page, '#delete-title')).left + 8);
  });

  it('stacks buttons that do not fit a row, the likeliest at the top and Cancel at the bottom', async () => {
    const { page } = await pages.open('alert', still);
    await page.locator('#open-three').click();
    const save = await box(page, '#three-save');
    const cancel = await box(page, '#three-cancel');
    const alert = await box(page, '#unsaved');
    expect(save.bottom).toBeLessThanOrEqual(cancel.top);
    expect(save.width).toBeGreaterThan(alert.width * 0.8);
    for (const id of ['#three-save', '#three-cancel', '#three-discard']) {
      const button = await box(page, id);
      expect(button.left, id).toBeGreaterThanOrEqual(alert.left);
      expect(button.right, id).toBeLessThanOrEqual(alert.right);
    }
  });

  it('stacks two buttons whose words do not fit side by side, Cancel at the bottom', async () => {
    const { page } = await pages.open('alert', still);
    await page.locator('#open-pair').click();
    const alert = await box(page, '#pair');
    const cancel = await box(page, '#pair-cancel');
    const empty = await box(page, '#pair-empty');
    expect(empty.bottom).toBeLessThanOrEqual(cancel.top);
    for (const button of [cancel, empty]) {
      expect(button.left).toBeGreaterThanOrEqual(alert.left);
      expect(button.right).toBeLessThanOrEqual(alert.right);
    }
    const words = await box(page, '#pair-empty', { text: true });
    expect(words.right).toBeLessThanOrEqual(empty.right);
  });

  it('stacks buttons whose words do not fit half a row, and wraps words too long for a row', async () => {
    const { page } = await pages.open('alert', still);
    await page.locator('#open-long').click();
    const alert = await box(page, '#long');
    const cancel = await box(page, '#long-cancel');
    const clear = await box(page, '#long-clear');
    const remove = await box(page, '#long-remove');
    // Clear Completed does not fit beside Cancel in half a row, so each takes a row.
    expect(clear.bottom).toBeLessThanOrEqual(cancel.top);
    expect(remove.bottom).toBeLessThanOrEqual(clear.top);
    expect(remove.height).toBeGreaterThan(clear.height);
    for (const id of ['#long-cancel', '#long-clear', '#long-remove']) {
      const button = await box(page, id);
      expect(button.left, id).toBeGreaterThanOrEqual(alert.left);
      expect(button.right, id).toBeLessThanOrEqual(alert.right);
      const words = await box(page, id, { text: true });
      expect(words.left, id).toBeGreaterThanOrEqual(button.left);
      expect(words.right, id).toBeLessThanOrEqual(button.right);
    }
  });

  it("closes by a button with that button's answer, without JavaScript", async () => {
    const { page } = await pages.open('alert', { ...still, javaScriptEnabled: false });
    await page.locator('#open').click();
    await page.locator('#confirm').click();
    await expect.poll(() => state(page, '#delete')).toMatchObject({ open: false, value: 'delete' });
  });

  it('is cancelled by Escape, and not by a tap outside it', async () => {
    const { page } = await pages.open('alert', still);
    await page.locator('#open').click();
    await page.mouse.click(20, 20);
    expect((await state(page, '#delete')).open).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page, '#delete')).open).toBe(false);
  });

  it('holds a field between its text and its buttons, where it needs an answer', async () => {
    const { page } = await pages.open('alert', still);
    await page.locator('#open-name').click();
    const field = await box(page, '#name');
    const title = await box(page, '#rename-title');
    const save = await box(page, '#name-save');
    expect(field.top).toBeGreaterThanOrEqual(title.bottom);
    expect(field.bottom).toBeLessThanOrEqual(save.top);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('name');
  });

  it('is set off from the page by an edge under forced colors, where it has no shadow', async () => {
    const { page } = await pages.open('alert', forced);
    await page.locator('#open').click();
    await expect.poll(() => style(page, '#delete', 'display')).not.toBe('none');
    expect(await style(page, '#delete', 'border-top-style')).toBe('solid');
    expect(await style(page, '#delete', 'border-top-width')).toBe('1px');
    expect(await style(page, '#cancel', 'border-top-style')).toBe('solid');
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
      const { page } = await pages.open('alert', { ...still, colorScheme: scheme, contrast });
      await page.locator('#open-three').click();
      expect(await illegibleOverAnyPage(page, '#unsaved')).toEqual([]);
    },
  );

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'alert')).toEqual([]);
  });

  it('scrolls inside itself at the largest text size, and stays within the window', async () => {
    const { page } = await pages.open('alert', still);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '53px';
    });
    await page.locator('#open-three').click();
    const alert = await box(page, '#unsaved');
    expect(alert.top).toBeGreaterThanOrEqual(0);
    expect(alert.bottom).toBeLessThanOrEqual(phone.viewport.height);
    expect(alert.right).toBeLessThanOrEqual(phone.viewport.width);
  });
});
