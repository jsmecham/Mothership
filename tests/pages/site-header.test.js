import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a site header', () => {
  it("sets the sections beside the site's name where they fit", async () => {
    const { page, problems } = await pages.open('site-header', desktop);
    const home = await box(page, '#home');
    const sections = await box(page, '#sections');
    expect(sections.left).toBeGreaterThan(home.right);
    expect(sections.top).toBeLessThan(home.bottom);
    expect(sections.right).toBeGreaterThan(desktop.viewport.width - 60);
    expect(problems).toEqual([]);
  });

  it('gives the sections a line of their own on a phone, and lets them scroll', async () => {
    const { page } = await pages.open('site-header');
    const home = await box(page, '#home');
    const sections = await box(page, '#sections');
    expect(sections.top).toBeGreaterThanOrEqual(home.bottom);

    const scrolls = await page.evaluate(() => {
      const sections = /** @type {HTMLElement} */ (document.getElementById('sections'));
      return sections.scrollWidth > sections.clientWidth;
    });
    expect(scrolls).toBe(true);
  });

  it('fades the sections beside them, not over them', async () => {
    const { page } = await pages.open('site-header');
    expect(await style(page, '#sections', 'mask-image')).toContain('linear-gradient');
    const fade = Number.parseFloat(await style(page, '#sections', 'padding-left'));
    expect(fade).toBeGreaterThan(0);

    // At rest the first section starts clear of the fade at the leading edge.
    const sections = await box(page, '#sections');
    expect((await box(page, '#first')).left).toBeCloseTo(sections.left + fade, 0);

    // Scrolled to the end, the last section ends clear of the fade at the other.
    await page.evaluate(() => {
      const sections = /** @type {HTMLElement} */ (document.getElementById('sections'));
      sections.scrollTo({ left: sections.scrollWidth, behavior: 'instant' });
    });
    await expect
      .poll(async () => Math.round((await box(page, '#last')).right))
      .toBe(Math.round(sections.right - fade));
  });

  it('sets the current section apart from the others', async () => {
    const { page } = await pages.open('site-header');
    expect(await style(page, '#here', 'font-weight')).toBe('600');
    expect(await style(page, '#here', 'color')).not.toBe(await style(page, '#first', 'color'));
  });

  it('gives every link a target a finger can hit', async () => {
    const { page } = await pages.open('site-header');
    for (const selector of ['#home', '#first', '#here']) {
      expect((await box(page, selector)).height).toBeGreaterThanOrEqual(44);
    }
  });

  it('scrolls away with the page', async () => {
    const { page } = await pages.open('site-header', { viewport: { width: 390, height: 120 } });
    await page.evaluate(() => scrollTo({ top: 200, behavior: 'instant' }));
    expect((await box(page, '.site-header')).bottom).toBeLessThanOrEqual(0);
  });

  it('stays at the top of the window when sticky', async () => {
    const { page } = await pages.open('site-header', { viewport: { width: 390, height: 120 } });
    await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
    expect((await box(page, '#sticky')).top).toBe(0);
  });

  it('keeps its text from growing with the largest text sizes', async () => {
    const { page } = await pages.open('site-header');
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '53px';
    });
    expect(Number.parseFloat(await style(page, '#home', 'font-size'))).toBeLessThan(24);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'site-header')).toEqual([]);
  });
});
