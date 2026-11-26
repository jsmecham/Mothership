import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { apart, box, colorAt, desktop, overflowing, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** Whether two colors are one color, give or take a browser's rounding. */
const same = (/** @type {number[]} */ one, /** @type {number[]} */ other) => apart(one, other) < 9;

/** The middle of a slider's height, where its track runs. */
const middle = (/** @type {{ top: number, height: number }} */ slider) =>
  slider.top + slider.height / 2;

describe('a slider', () => {
  it('fills the width it is given, as tall as a thing to touch', async () => {
    const { page, problems } = await pages.open('slider');
    const slider = await box(page, '#full');
    expect(slider.width).toBe(390 - 2 * slider.left);
    expect(slider.height).toBeGreaterThanOrEqual(44);
    expect(problems).toEqual([]);
  });

  it('fills its track up to the thumb without JavaScript, from the leading edge', async () => {
    const { page } = await pages.open('slider', { ...desktop, javaScriptEnabled: false });
    const size = await box(page, '#size');
    const fill = await colorAt(page, size.left + 10, middle(size));
    const plain = await colorAt(page, size.right - 10, middle(size));
    expect(same(fill, plain)).toBe(false);

    const full = await box(page, '#full');
    expect(same(await colorAt(page, full.left + 10, middle(full)), fill)).toBe(true);
    const empty = await box(page, '#empty');
    expect(same(await colorAt(page, empty.right - 10, middle(empty)), plain)).toBe(true);
    // Mirrored, the filled part is at the right.
    const mirrored = await box(page, '#mirrored');
    expect(same(await colorAt(page, mirrored.right - 10, middle(mirrored)), fill)).toBe(true);
    expect(same(await colorAt(page, mirrored.left + 10, middle(mirrored)), plain)).toBe(true);
  });

  describe("with the library's JavaScript", () => {
    /** Open the fixture and wait for the library's JavaScript to reach it. */
    const enhanced = async () => {
      const opened = await pages.open('slider', desktop);
      await expect
        .poll(() => opened.page.locator('#size').getAttribute('style'))
        .toContain('--slider-value: 0.25');
      return opened;
    };

    it('rounds the ends of its track', async () => {
      const { page, problems } = await enhanced();
      const full = await box(page, '#full');
      const ground = await colorAt(page, full.left + 20, full.top + 2);
      const fill = await colorAt(page, full.left + 20, middle(full));
      expect(same(fill, ground)).toBe(false);
      // Filled along its middle to the very end, and cut away at the corners,
      // where a pixel is more the ground's color than the fill's.
      expect(same(await colorAt(page, full.left + 1, middle(full)), fill)).toBe(true);
      for (const corner of [middle(full) - 3, middle(full) + 2]) {
        const color = await colorAt(page, full.left, corner);
        expect(apart(color, ground)).toBeLessThan(apart(color, fill));
      }
      // Without JavaScript the same corner is filled.
      const plain = await pages.open('slider', { ...desktop, javaScriptEnabled: false });
      const square = await colorAt(plain.page, full.left, middle(full) - 2);
      expect(apart(square, fill)).toBeLessThan(apart(square, ground));
      expect(problems).toEqual([]);
    });

    it('fills its track up to the thumb, and keeps up as the thumb moves', async () => {
      const { page } = await enhanced();
      const size = await box(page, '#size');
      const fill = await colorAt(page, size.left + 10, middle(size));
      const plain = await colorAt(page, size.right - 10, middle(size));
      const at = (/** @type {number} */ part) =>
        colorAt(page, size.left + size.width * part, middle(size));
      expect(same(await at(0.15), fill)).toBe(true);
      expect(same(await at(0.4), plain)).toBe(true);
      await page.locator('#size').fill('60');
      await expect.poll(async () => same(await at(0.4), fill)).toBe(true);
      expect(same(await at(0.75), plain)).toBe(true);
      // Mirrored, the filled part is at the right.
      const mirrored = await box(page, '#mirrored');
      expect(same(await colorAt(page, mirrored.right - 10, middle(mirrored)), fill)).toBe(true);
      expect(same(await colorAt(page, mirrored.left + 10, middle(mirrored)), plain)).toBe(true);
    });

    it('tells a slider that arrives later, and one put back by its form', async () => {
      const { page } = await enhanced();
      await page.evaluate(() => {
        const form = document.createElement('form');
        const slider = document.createElement('input');
        slider.type = 'range';
        slider.id = 'late';
        slider.setAttribute('value', '80');
        slider.setAttribute('aria-label', 'Late');
        form.append(slider);
        document.querySelector('main')?.append(form);
      });
      const value = () =>
        page.locator('#late').evaluate((slider) => slider.style.getPropertyValue('--slider-value'));
      await expect.poll(value).toBe('0.8');
      await page.locator('#late').fill('10');
      await expect.poll(value).toBe('0.1');
      await page.evaluate(() => document.querySelector('form')?.reset());
      await expect.poll(value).toBe('0.8');
    });
  });

  it('moves with the arrow keys', async () => {
    const { page } = await pages.open('slider');
    await page.locator('#size').focus();
    await page.keyboard.press('ArrowRight');
    expect(await page.locator('#size').inputValue()).toBe('26');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'slider')).toEqual([]);
  });
});
