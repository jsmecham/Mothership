import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a link to a place on the same page', () => {
  it('travels there smoothly only once the page has opened', async () => {
    const { context, page } = await pages.open('scrolling', desktop);
    await context.addInitScript(() => {
      addEventListener('DOMContentLoaded', () => {
        Object.assign(window, {
          opening: getComputedStyle(document.documentElement).scrollBehavior,
        });
      });
    });
    await page.goto(`${page.url()}#place`);
    await page.reload();
    expect(await page.evaluate(() => /** @type {any} */ (window).opening)).toBe('auto');
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior))
      .toBe('smooth');
  });

  it('jumps where motion is reduced', async () => {
    const { page } = await pages.open('scrolling', {
      ...desktop,
      reducedMotion: 'reduce',
    });
    // The behavior chooses in the frame after the page is shown; wait out the next.
    await page.evaluate(
      () =>
        new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        }),
    );
    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
    ).toBe('auto');
  });
});
