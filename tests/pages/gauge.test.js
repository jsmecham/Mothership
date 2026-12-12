import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { apart, box, colorAt, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a gauge', () => {
  it('is a bar as wide as its place, a little thicker than a progress bar', async () => {
    const { page, problems } = await pages.open('gauge');
    const gauge = await box(page, '#good');
    expect(gauge.width).toBe(390 - 2 * gauge.left);
    expect(gauge.height).toBeGreaterThan(7);
    expect(gauge.height).toBeLessThan(10);
    expect(Number.parseFloat(await style(page, '#good', 'border-radius'))).toBeGreaterThanOrEqual(
      4,
    );
    expect(problems).toEqual([]);
  });

  it('lines up with its label in a field', async () => {
    const { page } = await pages.open('gauge');
    const text = await page.locator('label[for="good"]').evaluate((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      return range.getBoundingClientRect().left;
    });
    const bar = await box(page, '#good');
    expect(bar.left).toBe(text);
    expect(bar.right).toBe(390 - text);
  });

  it('fills as far as its value, in a color that says how good the level is', async () => {
    const { page } = await pages.open('gauge');
    /** The color painted a part of the way along a gauge. */
    const at = async (/** @type {string} */ id, /** @type {number} */ part) => {
      const gauge = await box(page, `#${id}`);
      return colorAt(page, gauge.left + gauge.width * part, gauge.top + gauge.height / 2);
    };
    const good = await at('good', 0.1);
    const fair = await at('fair', 0.1);
    const poor = await at('poor', 0.1);
    const track = await at('good', 0.6);
    for (const [one, other] of [
      [good, fair],
      [fair, poor],
      [good, poor],
      [good, track],
    ]) {
      expect(apart(one ?? [], other ?? [])).toBeGreaterThan(60);
    }
    // Green where the level is best, and where a meter says nothing of its range.
    expect(good[1]).toBeGreaterThan(good[0] ?? 0);
    expect(apart(await at('plain', 0.25), good)).toBeLessThan(9);
    expect(apart(await at('plain', 0.75), track)).toBeLessThan(9);
    // Red where it is worst.
    expect(poor[0]).toBeGreaterThan(poor[1] ?? 0);
  });

  it('takes each of its three colors from a property a page sets on it or around it', async () => {
    const { page } = await pages.open('gauge');
    await page.evaluate(() => {
      document.body.style.setProperty('--gauge-good', 'rgb(10, 20, 200)');
      document.body.style.setProperty('--gauge-fair', 'rgb(200, 20, 200)');
      const poor = /** @type {HTMLElement} */ (document.getElementById('poor'));
      poor.style.setProperty('--gauge-poor', 'rgb(20, 200, 200)');
    });
    /** The color painted a tenth of the way along a gauge. */
    const start = async (/** @type {string} */ id) => {
      const gauge = await box(page, `#${id}`);
      return colorAt(page, gauge.left + gauge.width * 0.1, gauge.top + gauge.height / 2);
    };
    expect(apart(await start('good'), [10, 20, 200])).toBeLessThan(9);
    expect(apart(await start('fair'), [200, 20, 200])).toBeLessThan(9);
    expect(apart(await start('poor'), [20, 200, 200])).toBeLessThan(9);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'gauge')).toEqual([]);
  });
});
