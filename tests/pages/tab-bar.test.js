import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, forced, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a tab bar', () => {
  it('sets the section a person is in into its glass, in the accent as text', async () => {
    const { page, problems } = await pages.open('tab-bar');
    // The color a link takes, which is the accent made to be read.
    const link = await page.evaluate(() => {
      const probe = document.createElement('a');
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    expect(await style(page, '#scheduled', 'color')).toBe(link);
    expect(await style(page, '#scheduled', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, '#today', 'color')).not.toBe(link);
    expect(await style(page, '#today', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    // A symbol takes the color of its tab.
    expect(await style(page, '#scheduled svg', 'fill')).toBe(link);
    expect(problems).toEqual([]);
  });

  it('shares a narrow window among its tabs, each with its symbol above its name', async () => {
    const { page } = await pages.open('tab-bar', phone);
    const bar = await box(page, '#tabs');
    expect(bar.left).toBeGreaterThan(0);
    expect(bar.width).toBeGreaterThan(phone.viewport.width - 48);
    const widths = await Promise.all(
      ['#today', '#scheduled', '#lists', '#long'].map(async (tab) => (await box(page, tab)).width),
    );
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
    const symbol = await box(page, '#today svg');
    const name = await box(page, '#today span');
    expect(symbol.bottom).toBeLessThanOrEqual(name.top + 1);
    expect((await box(page, '#today')).height).toBeGreaterThanOrEqual(44);
  });

  it('floats in the middle of a wide window, each symbol beside its name', async () => {
    const { page } = await pages.open('tab-bar', desktop);
    const bar = await box(page, '#tabs');
    expect(bar.width).toBeLessThan(desktop.viewport.width - 200);
    expect(Math.abs(bar.left - (desktop.viewport.width - bar.right))).toBeLessThan(2);
    const symbol = await box(page, '#today svg');
    const name = await box(page, '#today span');
    expect(symbol.right).toBeLessThanOrEqual(name.left);
    // A tab is as wide as its own name, so a short one is not cut short to make
    // every tab the width of the longest.
    for (const tab of ['#today', '#scheduled', '#lists']) {
      const cut = await page
        .locator(`${tab} span:not(.badge)`)
        .evaluate((name) => name.scrollWidth > name.clientWidth);
      expect(cut, tab).toBe(false);
    }
    expect((await box(page, '#lists')).width).toBeLessThan((await box(page, '#scheduled')).width);
  });

  it('cuts a long name short inside its tab', async () => {
    const { page } = await pages.open('tab-bar', phone);
    const tab = await box(page, '#long');
    const name = await box(page, '#long span');
    expect(name.left).toBeGreaterThanOrEqual(tab.left);
    expect(name.right).toBeLessThanOrEqual(tab.right);
    expect(await style(page, '#long span', 'text-overflow')).toBe('ellipsis');
  });

  it('stays at the top of a wide window as the page scrolls, with a toolbar beneath it', async () => {
    const { page } = await pages.open('tab-bar', desktop);
    const rest = await box(page, '#tabs');
    expect(rest.top).toBeLessThan(20);
    await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
    const bar = await box(page, '#tabs');
    expect(bar.top).toBe(rest.top);
    const add = await box(page, '#add');
    expect(add.top).toBeGreaterThanOrEqual(bar.bottom);
    expect(add.top).toBeLessThan(bar.bottom + 40);
  });

  it('takes the bottom edge of a narrow window, and the page ends clear of it', async () => {
    const { page } = await pages.open('tab-bar', phone);
    const rest = await box(page, '#tabs');
    expect(rest.bottom).toBeGreaterThan(phone.viewport.height - 20);
    expect(rest.bottom).toBeLessThanOrEqual(phone.viewport.height);
    // The toolbar has the top edge to itself.
    expect((await box(page, '#toolbar')).top).toBe(0);

    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    const bar = await box(page, '#tabs');
    expect(bar.top).toBe(rest.top);
    expect((await box(page, 'main p:last-child')).bottom).toBeLessThanOrEqual(bar.top);
  });

  it('covers the page as it scrolls, but never a control a person moves to', async () => {
    const { page } = await pages.open('tab-bar', { ...phone, hasTouch: false });
    const bar = await box(page, '#tabs');
    // The page scrolls until a link lies beneath the bar, then Tab moves to it
    // from the control before it.
    await page.evaluate((barTop) => {
      const far = /** @type {HTMLElement} */ (document.getElementById('far'));
      scrollBy({ top: far.getBoundingClientRect().top - barTop - 8, behavior: 'instant' });
      const before = /** @type {HTMLElement} */ (document.querySelector('#inner a:last-child'));
      before.focus({ preventScroll: true });
    }, bar.top);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('far');
    const far = await box(page, '#far');
    expect(far.bottom).toBeLessThanOrEqual(bar.top);
    expect(far.top).toBeGreaterThanOrEqual(0);
  });

  it("is part of the page where it is not the page's own", async () => {
    const { page } = await pages.open('tab-bar', phone);
    expect(await style(page, '#inner', 'position')).toBe('sticky');
    const inner = await box(page, '#inner');
    const main = await box(page, 'main');
    expect(inner.top).toBeGreaterThanOrEqual(main.top);
  });

  it('holds its place while the page changes beneath it, moving from page to page', async () => {
    const { context, page } = await pages.open('docs/examples/photos/library/index.html');
    expect(await style(page, '.tab-bar', 'view-transition-name')).toBe('tab-bar-held');
    // What the browser animates as the next page is shown: each part by its name.
    await context.addInitScript(() => {
      addEventListener('pagereveal', (event) => {
        const transition = event.viewTransition;
        if (!transition) {
          return Object.assign(window, { parts: null });
        }
        void transition.ready.then(() => {
          const parts = document
            .getAnimations()
            .map((animation) => /** @type {KeyframeEffect} */ (animation.effect).pseudoElement);
          Object.assign(window, { parts });
        });
      });
    });
    // A browser transitions only from a page it has already shown.
    await page.reload();
    await page.waitForFunction(() => 'parts' in window);
    await page.evaluate(() => Reflect.deleteProperty(window, 'parts'));
    await page.getByRole('link', { name: 'Albums' }).click();
    await page.waitForURL('**/albums/index.html');
    await page.waitForFunction(() => 'parts' in window);
    const parts = await page.evaluate(() => /** @type {any} */ (window).parts);
    // A browser may show a page without the transition it was offered.
    if (parts === null) {
      return;
    }
    expect(parts).toContain('::view-transition-group(tab-bar-held)');
    // The bar is no part of the page that dissolves.
    expect(parts).toContain('::view-transition-old(root)');
  });

  it("holds no place where it is not the page's own", async () => {
    const { page } = await pages.open('tab-bar');
    expect(await style(page, '#inner', 'view-transition-name')).toBe('none');
  });

  it('sets a badge at the upper trailing corner of a symbol, and after the name in a wide window', async () => {
    const narrow = await pages.open('tab-bar', phone);
    const symbol = await box(narrow.page, '#lists svg');
    const badge = await box(narrow.page, '#badge');
    const tab = await box(narrow.page, '#lists');
    expect(badge.left).toBeGreaterThan(symbol.left + symbol.width / 2);
    expect(badge.top).toBeLessThan(symbol.top + symbol.height / 2);
    expect(badge.top).toBeGreaterThanOrEqual(tab.top);
    expect(badge.right).toBeLessThanOrEqual(tab.right);
    // The badge takes no room from the name beneath it.
    expect((await box(narrow.page, '#lists span:not(.badge)')).width).toBeGreaterThan(20);

    const wide = await pages.open('tab-bar', desktop);
    const name = await box(wide.page, '#lists span:not(.badge)');
    expect((await box(wide.page, '#badge')).left).toBeGreaterThanOrEqual(name.right);
  });

  it('shows where the keyboard is', async () => {
    const { page } = await pages.open('tab-bar', desktop);
    await page.keyboard.press('Tab');
    expect(await style(page, '#today', 'outline-style')).toBe('solid');
  });

  it('is set off from the page by an edge under forced colors, where glass is not drawn', async () => {
    const { page } = await pages.open('tab-bar', forced);
    expect(await style(page, '#tabs', 'outline-style')).toBe('solid');
    expect(await style(page, '#scheduled', 'outline-style')).toBe('solid');
    expect(await style(page, '#today', 'outline-style')).toBe('none');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'tab-bar')).toEqual([]);
  });
});
