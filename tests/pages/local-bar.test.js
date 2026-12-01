import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, forced, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a local bar', () => {
  it('stays at the top of the window once the site header has scrolled away', async () => {
    const { page, problems } = await pages.open('local-bar', desktop);
    const site = await box(page, '#site');
    expect((await box(page, '#bar')).top).toBe(site.bottom);
    await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
    expect((await box(page, '#bar')).top).toBe(0);
    expect((await box(page, '#site')).bottom).toBeLessThan(0);
    expect(problems).toEqual([]);
  });

  it('underlines the page a person is on, along its own lower edge', async () => {
    const { page } = await pages.open('local-bar', desktop);
    const line = (/** @type {string} */ id) => style(page, id, 'border-block-end-color');
    expect(await line('#here')).toBe(await style(page, '#here', 'color'));
    expect(await line('#overview')).toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, '#here', 'color')).not.toBe(await style(page, '#overview', 'color'));
    const bar = await box(page, '#bar');
    expect(Math.abs((await box(page, '#here')).bottom - bar.bottom)).toBeLessThan(2);
  });

  it('sets the name of the part as a title, before its pages', async () => {
    const { page } = await pages.open('local-bar', desktop);
    expect(Number.parseFloat(await style(page, '#name', 'font-size'))).toBeGreaterThan(
      Number.parseFloat(await style(page, '#overview', 'font-size')),
    );
    expect((await box(page, '#name')).right).toBeLessThanOrEqual((await box(page, '#pages')).left);
  });

  it('scrolls its pages sideways in a narrow window, each a thing to touch', async () => {
    const { page } = await pages.open('local-bar', phone);
    const bar = await box(page, '#bar');
    expect(bar.right).toBeLessThanOrEqual(phone.viewport.width);
    expect((await box(page, '#last')).left).toBeGreaterThan(phone.viewport.width);
    await page.locator('#last').scrollIntoViewIfNeeded();
    expect((await box(page, '#last')).right).toBeLessThanOrEqual(phone.viewport.width);
    expect((await box(page, '#overview')).height).toBeGreaterThanOrEqual(44);
    // The name stays put while the pages scroll.
    expect((await box(page, '#name')).left).toBeGreaterThanOrEqual(0);
  });

  it('shows where the keyboard is', async () => {
    const { page } = await pages.open('local-bar', desktop);
    await page.locator('#overview').focus();
    await page.keyboard.press('Tab');
    expect(await style(page, '#here', 'outline-style')).toBe('solid');
  });

  it('draws only the line beneath the page a person is on under forced colors', async () => {
    const { page } = await pages.open('local-bar', forced);
    const canvas = await page.evaluate(() => {
      const probe = document.createElement('i');
      document.body.append(probe);
      probe.style.setProperty('color', 'Canvas');
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    expect(await style(page, '#overview', 'border-bottom-color')).toBe(canvas);
    expect(await style(page, '#here', 'border-bottom-color')).not.toBe(canvas);
    expect(await style(page, '#here', 'border-top-color')).toBe(canvas);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'local-bar')).toEqual([]);
  });
});
