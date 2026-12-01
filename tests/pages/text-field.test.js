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
        Number.parseFloat(style.borderLeftWidth) +
        Number.parseFloat(style.paddingLeft)
      );
    });
    expect(label.left).toBe(inset);
    expect(hint.left).toBe(inset);
    expect(problems).toEqual([]);
  });

  it('never sets its text below 16px, whatever its control size', async () => {
    const { page } = await pages.open('text-field');
    for (const selector of ['#name', '#notes', '#repeat']) {
      expect(Number.parseFloat(await style(page, selector, 'font-size'))).toBeGreaterThanOrEqual(
        16,
      );
    }
  });

  it('sets an error apart from a hint', async () => {
    const { page } = await pages.open('text-field');
    expect(await style(page, '#field-error', 'color')).not.toBe(
      await style(page, '#field-hint', 'color'),
    );
  });

  it('marks the edge of a field the page says is invalid', async () => {
    const { page } = await pages.open('text-field');
    expect(await style(page, '#notes', 'border-top-color')).toBe(
      await style(page, '#field-error', 'color'),
    );
    expect(await style(page, '#name', 'border-top-color')).not.toBe(
      await style(page, '#field-error', 'color'),
    );
  });

  it('sets a clear button at the end of a field that holds something, and empties it', async () => {
    const { page, problems } = await pages.open('text-field');
    if (!(await page.evaluate(() => CSS.supports('anchor-scope: --text-field-input')))) {
      return;
    }
    const field = await box(page, '#title');
    const clear = await box(page, '#clear');
    expect(clear.right).toBeCloseTo(field.right, 0);
    expect(clear.top).toBeCloseTo(field.top, 0);
    expect(clear.height).toBeCloseTo(field.height, 0);
    expect(clear.width).toBeGreaterThanOrEqual(28);
    // The field is no taller for it, and its hint keeps its place.
    expect(field.height).toBe((await box(page, '#name')).height);

    await page.getByRole('button', { name: 'Clear' }).click();
    expect(await page.locator('#title').inputValue()).toBe('');
    expect(await page.locator('#title').evaluate((input) => input.matches(':focus'))).toBe(true);
    await expect.poll(() => style(page, '#clear', 'display')).toBe('none');
    await page.locator('#title').fill('Brief the support team');
    await expect.poll(() => style(page, '#clear', 'display')).toBe('block');
    expect(problems).toEqual([]);
  });

  it('shows no clear button where JavaScript does not run to work it', async () => {
    const { page } = await pages.open('text-field', { javaScriptEnabled: false });
    expect(await style(page, '#clear', 'display')).toBe('none');
  });

  it('opens a text view three lines tall, and grows it with what is typed', async () => {
    const { page } = await pages.open('text-field');
    const line = Number.parseFloat(await style(page, '#view', 'line-height'));
    const height = async () => (await box(page, '#view')).height;
    const empty = await height();
    expect(empty).toBeGreaterThan(3 * line);
    expect(empty).toBeLessThan(4 * line + 20);
    if (!(await page.evaluate(() => CSS.supports('field-sizing: content')))) {
      return;
    }

    await page.locator('#view').fill(Array.from({ length: 6 }, (_, at) => `Line ${at}`).join('\n'));
    const six = await height();
    expect(six).toBeGreaterThan(empty + 2 * line);
    // Past twelve lines it stops growing and scrolls.
    await page
      .locator('#view')
      .fill(Array.from({ length: 40 }, (_, at) => `Line ${at}`).join('\n'));
    expect(await height()).toBeLessThan(13 * line + 20);
    expect(
      await page.locator('#view').evaluate((view) => view.scrollHeight > view.clientHeight),
    ).toBe(true);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'text-field')).toEqual([]);
  });
});
