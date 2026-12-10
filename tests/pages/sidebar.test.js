import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** A phone where motion is reduced, so the sidebar is in place at once. */
const still = { ...phone, reducedMotion: /** @type {const} */ ('reduce') };

/** Whether the sidebar is shown as a popover. */
const open = (/** @type {import('playwright').Page} */ page) =>
  page.locator('#sidebar').evaluate((sidebar) => sidebar.matches(':popover-open'));

describe('a sidebar in a wide window', () => {
  it('stays in view at the leading side, as tall as the window, with the page beside it', async () => {
    const { page, problems } = await pages.open('sidebar', desktop);
    const sidebar = await box(page, '#sidebar');
    expect(sidebar.left).toBeLessThan(20);
    expect(sidebar.height).toBeGreaterThan(desktop.viewport.height - 40);
    expect((await box(page, '#main')).left).toBeGreaterThanOrEqual(sidebar.right);
    expect((await box(page, '#toolbar')).left).toBeGreaterThanOrEqual(sidebar.right);
    await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
    expect((await box(page, '#sidebar')).top).toBe(sidebar.top);
    expect(problems).toEqual([]);
  });

  it('hides the button that would bring it in', async () => {
    const { page } = await pages.open('sidebar', desktop);
    expect(await style(page, '#toggle', 'display')).toBe('none');
  });

  it('marks the place a person is in, and sets each symbol in the accent', async () => {
    const { page } = await pages.open('sidebar', desktop);
    expect(await style(page, '#scheduled', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, '#today', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, '#today svg', 'fill')).toBe(
      await style(page, '#add', 'background-color'),
    );
  });

  it('wraps a long name inside it, and sets a group in from its name', async () => {
    const { page } = await pages.open('sidebar', desktop);
    const sidebar = await box(page, '#sidebar');
    const long = await box(page, '#long');
    expect(long.right).toBeLessThanOrEqual(sidebar.right);
    expect(long.height).toBeGreaterThan((await box(page, '#groceries')).height);
    expect((await box(page, '#nested')).left).toBeGreaterThan((await box(page, '#groceries')).left);
  });

  it('keeps a badge at the trailing edge of its row', async () => {
    const { page } = await pages.open('sidebar', desktop);
    const row = await box(page, '#groceries');
    const badge = await box(page, '#badge');
    expect(badge.right).toBeGreaterThan(row.right - 20);
    expect(badge.right).toBeLessThanOrEqual(row.right);
  });

  it('shows where the keyboard is', async () => {
    const { page } = await pages.open('sidebar', desktop);
    await page.keyboard.press('Tab');
    expect(await style(page, '#today', 'outline-style')).toBe('solid');
  });
});

describe('a sidebar in a narrow window', () => {
  it('waits out of sight, and comes in over the page from the leading edge by its button', async () => {
    const { page, problems } = await pages.open('sidebar', still);
    expect(await style(page, '#sidebar', 'display')).toBe('none');
    // The page has the whole width.
    expect((await box(page, '#main')).left).toBe(0);

    await page.locator('#toggle').click();
    expect(await open(page)).toBe(true);
    await expect.poll(async () => (await box(page, '#sidebar')).left).toBeLessThan(20);
    const sidebar = await box(page, '#sidebar');
    expect(sidebar.left).toBeGreaterThanOrEqual(0);
    expect(sidebar.right).toBeLessThan(phone.viewport.width - 40);
    expect(sidebar.height).toBeGreaterThan(phone.viewport.height - 40);
    expect(problems).toEqual([]);
  });

  it('leaves by Escape and by a tap outside it', async () => {
    const { page } = await pages.open('sidebar', still);
    await page.locator('#toggle').click();
    await page.keyboard.press('Escape');
    expect(await open(page)).toBe(false);

    await page.locator('#toggle').click();
    expect(await open(page)).toBe(true);
    await page.mouse.click(phone.viewport.width - 10, 400);
    expect(await open(page)).toBe(false);
  });

  it('draws its button as a window with its leading column filled', async () => {
    const { page } = await pages.open('sidebar', still);
    const toggle = await box(page, '#toggle');
    expect(toggle.width).toBeGreaterThanOrEqual(44);
    expect(toggle.height).toBeGreaterThanOrEqual(44);
    const glyph = await page.evaluate(() => {
      const style = getComputedStyle(
        /** @type {Element} */ (document.querySelector('#toggle')),
        '::before',
      );
      return { content: style.content, image: style.backgroundImage };
    });
    expect(glyph.content).toBe('""');
    expect(glyph.image).toContain('linear-gradient');
  });

  it('is part of the page where it is not a popover', async () => {
    const { page } = await pages.open('sidebar', still);
    const plain = await box(page, '#plain');
    const main = await box(page, '#main');
    expect(await style(page, '#plain', 'position')).toBe('static');
    expect(plain.left).toBeGreaterThanOrEqual(main.left);
    expect(plain.right).toBeLessThanOrEqual(main.right);
    expect((await box(page, '#plain-link')).height).toBeGreaterThanOrEqual(44);
  });
});

describe('a sidebar on a page with a tab bar', () => {
  const both = 'tests/fixtures/sidebar-with-tab-bar.html';
  /** Whether each of the two is shown. */
  const shown = (/** @type {import('playwright').Page} */ page) =>
    page.evaluate(() => ({
      tabs: getComputedStyle(/** @type {Element} */ (document.querySelector('#tabs'))).display,
      sidebar: getComputedStyle(/** @type {Element} */ (document.querySelector('#sidebar')))
        .display,
    }));

  it('leaves the top of a wide window to the tab bar until it is brought in', async () => {
    const { page, problems } = await pages.open(both, desktop);
    expect(await shown(page)).toEqual({ tabs: 'flex', sidebar: 'none' });
    // The page has the whole width, and the button waits on the tab bar's glass.
    expect((await box(page, '#main')).left).toBeLessThan(200);
    const button = await box(page, '#bring-in');
    const tabs = await box(page, '#tabs');
    expect(button.left).toBeGreaterThanOrEqual(tabs.left);
    expect(button.right).toBeLessThanOrEqual((await box(page, '#tab-today')).left);
    expect(problems).toEqual([]);
  });

  it("takes the tab bar's place when its button is pressed, and gives it back", async () => {
    const { page } = await pages.open(both, desktop);
    await page.locator('#bring-in').click();
    expect(await shown(page)).toEqual({ tabs: 'none', sidebar: 'block' });
    // In view beside the page, not over it as a popover is.
    expect(await page.locator('#sidebar').evaluate((s) => s.matches(':popover-open'))).toBe(false);
    const sidebar = await box(page, '#sidebar');
    expect((await box(page, '#main')).left).toBeGreaterThanOrEqual(sidebar.right);
    // With the tab bar gone the toolbar has the top edge.
    expect((await box(page, '#toolbar')).top).toBe(0);
    expect(await page.locator('#put-away').getAttribute('aria-expanded')).toBe('true');
    expect(await page.locator('#bring-in').getAttribute('aria-expanded')).toBe('true');

    await page.locator('#put-away').click();
    expect(await page.locator('#put-away').getAttribute('aria-expanded')).toBe('false');
    // The sidebar leaves as a popover does, toward the leading edge.
    await expect.poll(() => shown(page)).toEqual({ tabs: 'flex', sidebar: 'none' });
  });

  it('remembers which of the two was chosen on the next page', async () => {
    const { page } = await pages.open(both, desktop);
    await page.locator('#bring-in').click();
    await page.reload();
    await expect.poll(() => shown(page)).toEqual({ tabs: 'none', sidebar: 'block' });
    await page.locator('#put-away').click();
    await page.reload();
    await expect.poll(() => shown(page)).toEqual({ tabs: 'flex', sidebar: 'none' });
  });

  it('leaves a narrow window to the tab bar alone', async () => {
    const { page } = await pages.open(both, still);
    expect(await shown(page)).toEqual({ tabs: 'flex', sidebar: 'none' });
    expect(await style(page, '#bring-in', 'display')).toBe('none');
    // Even where a wide window chose the sidebar.
    await page.evaluate(() => localStorage.setItem('mothership-sidebar-shown', 'true'));
    await page.reload();
    expect(await shown(page)).toEqual({ tabs: 'flex', sidebar: 'none' });
  });

  it('comes in as a popover in a wide window without JavaScript', async () => {
    const { page } = await pages.open(both, { ...desktop, javaScriptEnabled: false });
    expect(await shown(page)).toEqual({ tabs: 'flex', sidebar: 'none' });
    await page.locator('#bring-in').click();
    expect(await open(page)).toBe(true);
    expect((await shown(page)).tabs).toBe('flex');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, both)).toEqual([]);
  });
});

describe('a sidebar', () => {
  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'sidebar')).toEqual([]);
  });
});
