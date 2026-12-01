import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('the utilities', () => {
  it('hide what is hidden', async () => {
    const { page, problems } = await pages.open('utilities');
    expect(await style(page, '#hidden', 'display')).toBe('none');
    expect(await style(page, '#shown', 'display')).not.toBe('none');
    expect(problems).toEqual([]);
  });

  it('keep visually hidden text out of the page and in the accessibility tree', async () => {
    const { page } = await pages.open('utilities');
    const box = await page.locator('#offscreen').boundingBox();
    expect(box?.width).toBeLessThanOrEqual(1);
    await expect.poll(() => page.getByText('Only for assistive technology').count()).toBe(1);
  });

  it('hand an unstyled subtree back to the browser', async () => {
    const { page } = await pages.open('utilities', desktop);
    expect(await style(page, '#unstyled', 'color')).not.toBe(await style(page, '#styled', 'color'));
  });

  it('set content in a text style', async () => {
    const { page } = await pages.open('utilities');
    const size = async (/** @type {string} */ id) =>
      Number.parseFloat(await style(page, `#${id}`, 'font-size'));
    expect(await size('large-title')).toBeGreaterThan(await size('body'));
    expect(await size('body')).toBeGreaterThan(await size('caption'));
    expect(await style(page, '#caption', 'color')).not.toBe(await style(page, '#body', 'color'));
  });

  it('give every digit one width, so a number holds its width as it changes', async () => {
    const { page } = await pages.open('utilities');
    expect(await style(page, '#digits', 'font-variant-numeric')).toBe('tabular-nums');
    expect((await box(page, '#digits')).width).toBe((await box(page, '#other-digits')).width);
  });

  it('fit narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'utilities')).toEqual([]);
  });
});
