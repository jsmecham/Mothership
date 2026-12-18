import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

const parts = ['#lead', '#aside', '#first-half', '#second-half', '#whole'];

describe('a dashboard', () => {
  it('stacks every part across its width, in order, where it is narrow', async () => {
    const { page, problems } = await pages.open('dashboard');
    const dashboard = await box(page, '#dashboard');
    let bottom = dashboard.top - 1;
    for (const id of parts) {
      const part = await box(page, id);
      expect(part.width).toBe(dashboard.width);
      expect(part.top).toBeGreaterThan(bottom);
      bottom = part.bottom;
    }
    expect(problems).toEqual([]);
  });

  it('sets parts side by side by their share of the row where it is wide', async () => {
    const { page } = await pages.open('dashboard', desktop);
    const dashboard = await box(page, '#dashboard');
    const lead = await box(page, '#lead');
    const aside = await box(page, '#aside');
    const first = await box(page, '#first-half');
    const second = await box(page, '#second-half');
    const whole = await box(page, '#whole');
    expect(aside.top).toBe(lead.top);
    expect(aside.height).toBe(lead.height);
    expect(lead.left).toBe(dashboard.left);
    expect(aside.right).toBe(dashboard.right);
    const gap = aside.left - lead.right;
    expect(Math.abs(lead.width - (2 * aside.width + gap))).toBeLessThan(1);
    expect(second.top).toBe(first.top);
    expect(first.top).toBeGreaterThan(lead.bottom);
    expect(Math.abs(first.width - second.width)).toBeLessThan(1);
    expect(whole.width).toBe(dashboard.width);
    expect(whole.top).toBeGreaterThan(first.bottom);
  });

  it('lets the page that holds it wider than a column of text', async () => {
    const { page } = await pages.open('dashboard', { viewport: { width: 1400, height: 800 } });
    const main = await box(page, '#main');
    expect(main.width).toBeGreaterThan(44 * 17);
    expect(main.width).toBeLessThan(1400);
  });

  it('splits by its own width, not the window', async () => {
    const { page } = await pages.open('dashboard', desktop);
    await page.evaluate(() => {
      const main = /** @type {HTMLElement} */ (document.getElementById('main'));
      main.style.setProperty('max-inline-size', '40rem');
    });
    const dashboard = await box(page, '#dashboard');
    expect((await box(page, '#lead')).width).toBe(dashboard.width);
    expect((await box(page, '#aside')).top).toBeGreaterThan((await box(page, '#lead')).bottom);
  });

  it('stacks again at the largest text sizes', async () => {
    const { page } = await pages.open('dashboard', desktop);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '34px';
    });
    const dashboard = await box(page, '#dashboard');
    expect((await box(page, '#lead')).width).toBe(dashboard.width);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'dashboard')).toEqual([]);
  });
});
