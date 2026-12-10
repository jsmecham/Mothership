import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** A phone where motion is reduced, so a page is in view at once. */
const still = { ...phone, reducedMotion: /** @type {const} */ ('reduce') };

/** The ids of the dots that are marked as the page in view. */
const marked = (/** @type {import('playwright').Page} */ page) =>
  page.locator('#control > a[aria-current]').evaluateAll((dots) => dots.map((dot) => dot.id));

/** The id of the page that fills the view. */
const inView = (/** @type {import('playwright').Page} */ page) =>
  page.locator('#pages').evaluate((pages) => {
    const view = pages.getBoundingClientRect();
    return [...pages.children].find(
      (child) => Math.abs(child.getBoundingClientRect().left - view.left) < 1,
    )?.id;
  });

describe('pages', () => {
  it('lays its pages in a row, each as wide as the view, with no scroll bar', async () => {
    const { page, problems } = await pages.open('page-control');
    const view = await box(page, '#pages');
    for (const id of ['#cupertino', '#london', '#tokyo']) {
      expect((await box(page, id)).width).toBe(view.width);
    }
    expect((await box(page, '#london')).left).toBe(view.right);
    expect(await style(page, '#pages', 'scrollbar-width')).toBe('none');
    expect(problems).toEqual([]);
  });

  it('settles on a whole page, however far it is scrolled', async () => {
    const { page } = await pages.open('page-control');
    const width = (await box(page, '#pages')).width;
    // A little past halfway to the second page: the second page is the nearer.
    await page.locator('#pages').evaluate((pages, left) => pages.scrollTo({ left }), width * 0.6);
    await expect.poll(() => inView(page)).toBe('london');
  });

  it('moves a page at a time with the arrow keys', async () => {
    const { page } = await pages.open('page-control');
    await page.locator('#pages').focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => inView(page)).toBe('london');
    expect(await style(page, '#pages', 'outline-style')).toBe('solid');
  });
});

describe('a page control', () => {
  it('is a centered row of dots, the one for the page in view solid', async () => {
    const { page } = await pages.open('page-control');
    const control = await box(page, '#control');
    const main = await box(page, 'main');
    expect(Math.abs(control.left + control.width / 2 - (main.left + main.width / 2))).toBeLessThan(
      1,
    );
    const dot = (/** @type {string} */ id) =>
      page.locator(id).evaluate((link) => {
        const dot = getComputedStyle(link, '::before');
        return {
          color: dot.backgroundColor,
          size: Number.parseFloat(dot.inlineSize),
          radius: dot.borderRadius,
        };
      });
    const current = await dot('#first');
    const other = await dot('#second');
    expect(current.size).toBeLessThan(10);
    expect(current.radius).toBe('50%');
    expect(current.color).toBe(await style(page, 'h1', 'color'));
    expect(other.color).not.toBe(current.color);
    // Each dot is a target at least 24 pixels square, the dots side by side.
    const target = await box(page, '#second');
    expect(target.width).toBeGreaterThanOrEqual(24);
    expect(target.height).toBeGreaterThanOrEqual(24);
    // What a finger touches is as tall as any control.
    expect((await box(page, '#first')).height).toBeGreaterThanOrEqual(44);
  });

  it('marks the dot of the page in view as the pages scroll', async () => {
    const { page, problems } = await pages.open('page-control');
    expect(await marked(page)).toEqual(['first']);
    const width = (await box(page, '#pages')).width;
    await page.locator('#pages').evaluate((pages, left) => pages.scrollTo({ left }), width * 2);
    await expect.poll(() => marked(page)).toEqual(['third']);
    expect(problems).toEqual([]);
  });

  it('brings a page into view by its dot, without leaving the page it is on', async () => {
    const { page } = await pages.open('page-control', still);
    const before = await page.evaluate(() => [location.href, history.length]);
    await page.locator('#second').click();
    await expect.poll(() => inView(page)).toBe('london');
    await expect.poll(() => marked(page)).toEqual(['second']);
    expect(await page.evaluate(() => [location.href, history.length])).toEqual(before);
  });

  it('opens with the dot marked of the page the address names', async () => {
    const { page } = await pages.open('page-control');
    // Arrived at afresh, as from a link on another page.
    const address = page.url();
    await page.goto('about:blank');
    await page.goto(`${address}#tokyo`);
    await expect.poll(() => inView(page)).toBe('tokyo');
    await expect.poll(() => marked(page)).toEqual(['third']);
  });

  it('jumps to a page by its dot without JavaScript', async () => {
    const { page } = await pages.open('page-control', { ...phone, javaScriptEnabled: false });
    await page.locator('#third').click();
    await expect.poll(() => inView(page)).toBe('tokyo');
    expect(page.url()).toMatch(/#tokyo$/);
  });

  it('cuts off more dots than fit, and never wraps them', async () => {
    const { page } = await pages.open('page-control');
    const many = await box(page, '#many');
    expect(many.width).toBeLessThanOrEqual(phone.viewport.width);
    expect(many.height).toBe((await box(page, '#control')).height);
  });

  it('shows where the keyboard is', async () => {
    const { page } = await pages.open('page-control');
    await page.locator('#second').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    expect(await style(page, '#second', 'outline-style')).toBe('solid');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'page-control')).toEqual([]);
  });
});
