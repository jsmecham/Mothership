import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a text field', () => {
  it('lines up with its label and hint', async () => {
    const { page, problems } = await pages.open('text-field');
    const label = await box(page, '#field-label', { text: true });
    const hint = await box(page, '#field-hint', { text: true });
    const inset = await page.evaluate(() => {
      const field = /** @type {HTMLElement} */ (document.getElementById('name'));
      const style = getComputedStyle(field);
      return (
        field.getBoundingClientRect().left +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.paddingLeft)
      );
    });
    expect(label.left).toBe(inset);
    expect(hint.left).toBe(inset);
    expect(problems).toEqual([]);
  });

  it('never sets its text below 16px, whatever its control size', async () => {
    const { page } = await pages.open('text-field');
    for (const selector of ['#name', '#notes', '#repeat']) {
      expect(parseFloat(await style(page, selector, 'font-size'))).toBeGreaterThanOrEqual(16);
    }
  });

  it('sets an error apart from a hint', async () => {
    const { page } = await pages.open('text-field');
    expect(await style(page, '#field-error', 'color')).not.toBe(
      await style(page, '#field-hint', 'color'),
    );
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'text-field')).toEqual([]);
  });
});
