import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a badge', () => {
  it('is a circle around one digit, and a capsule around more', async () => {
    const { page, problems } = await pages.open('badge');
    const one = await box(page, '#one');
    const many = await box(page, '#many');
    expect(one.width).toBe(one.height);
    expect(many.height).toBe(one.height);
    expect(many.width).toBeGreaterThan(one.width * 1.5);
    expect(Number.parseFloat(await style(page, '#many', 'border-radius'))).toBeGreaterThanOrEqual(
      many.height / 2,
    );
    expect(problems).toEqual([]);
  });

  it('is red with white numbers, whatever the accent', async () => {
    const { page } = await pages.open('badge');
    const [red = 0, green = 0, blue = 0] =
      (await style(page, '#one', 'background-color')).match(/\d+/g)?.map(Number) ?? [];
    expect(red).toBeGreaterThan(200);
    expect(red).toBeGreaterThan(green + 100);
    expect(red).toBeGreaterThan(blue + 100);
    expect(await style(page, '#one', 'color')).toBe('rgb(255, 255, 255)');
  });

  it('takes its color and its numbers’ from properties a page sets on it or around it', async () => {
    const { page } = await pages.open('badge');
    await page.evaluate(() => {
      document.body.style.setProperty('--badge-tone', 'rgb(1, 2, 3)');
      document.body.style.setProperty('--badge-ink', 'rgb(250, 251, 252)');
    });
    expect(await style(page, '#one', 'background-color')).toBe('rgb(1, 2, 3)');
    expect(await style(page, '#in-row', 'color')).toBe('rgb(250, 251, 252)');
  });

  it('sits at the trailing edge of a list row, inside the row', async () => {
    const { page } = await pages.open('badge');
    const row = await box(page, '#row');
    const badge = await box(page, '#in-row');
    expect(badge.left).toBeGreaterThan(row.left + row.width / 2);
    expect(row.height).toBe((await box(page, '#plain-row')).height);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'badge')).toEqual([]);
  });
});
