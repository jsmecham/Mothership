import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * The content of a pseudo-element: `none` where it draws nothing.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {'::before' | '::after'} pseudo
 */
function drawn(page, selector, pseudo) {
  return page.evaluate(
    ({ selector, pseudo }) =>
      getComputedStyle(/** @type {Element} */ (document.querySelector(selector)), pseudo).content,
    { selector, pseudo },
  );
}

describe('a list', () => {
  it('gives every single-line row the same height', async () => {
    const { page, problems } = await pages.open('list');
    const heights = await Promise.all(
      ['#link-row', '#plain-row', '#same-page-row'].map(
        async (row) => (await box(page, row)).height,
      ),
    );
    expect(heights).toEqual([50, 50, 50]);
    expect(problems).toEqual([]);
  });

  it('moves a value that does not fit below its label, at the trailing edge', async () => {
    const { page } = await pages.open('list');
    const row = await box(page, '#long-row');
    const detail = await box(page, '#long-detail');
    expect(detail.bottom).toBeLessThanOrEqual(row.bottom);
    expect(detail.top).toBeGreaterThan(row.top + 40);
    expect(detail.right).toBeGreaterThan(row.right - 60);
  });

  it("keeps a label's words whole, and wraps a value beside it in the room left", async () => {
    const { page } = await pages.open('list');
    const term = await box(page, '#term');
    const value = await box(page, '#value');
    const line = parseFloat(
      await page.locator('#term').evaluate((t) => getComputedStyle(t).lineHeight),
    );
    expect(term.height).toBeLessThan(line * 1.5);
    expect(value.height).toBeGreaterThan(line * 1.5);
    expect(value.left).toBeGreaterThan(term.right);
  });

  it('never breaks a short value beside a long label, which wraps instead', async () => {
    for (const width of [320, 390]) {
      const { page } = await pages.open('list', { viewport: { width, height: 800 } });
      const line = parseFloat(
        await page.locator('#short-value').evaluate((value) => getComputedStyle(value).lineHeight),
      );
      expect((await box(page, '#short-value')).height, `${width}`).toBeLessThan(line * 1.5);
      expect((await box(page, '#long-term')).height, `${width}`).toBeGreaterThan(line * 1.5);
    }
  });

  it("moves a link row's value below its label where it does not fit, on one line", async () => {
    const { page } = await pages.open('list', { viewport: { width: 390, height: 800 } });
    const label = await box(page, '#link-value-row a', { text: true });
    const value = await box(page, '#link-value');
    const line = parseFloat(
      await page.locator('#link-value').evaluate((value) => getComputedStyle(value).lineHeight),
    );
    expect(value.height).toBeLessThan(line * 1.5);
    expect(value.top).toBeGreaterThanOrEqual(label.top + line * 0.9);
  });

  it('gives a value the room its label leaves, so its box holds still as it changes', async () => {
    const { page } = await pages.open('list');
    const row = await box(page, '#count-row');
    const term = await box(page, '#count-term');
    const count = await box(page, '#count');
    const words = await box(page, '#count', { text: true });
    expect(count.left - term.right).toBeLessThan(24);
    expect(row.right - count.right).toBeLessThan(24);
    expect(words.right).toBeGreaterThan(count.right - 1);
    await page.locator('#count').evaluate((count) => {
      count.textContent = '1,204';
    });
    expect(await box(page, '#count')).toEqual(count);
  });

  it('shows a disclosure indicator only on a link that leads to another page', async () => {
    const { page } = await pages.open('list');
    expect(await drawn(page, '#link-row a', '::after')).toBe('""');
    expect(await drawn(page, '#same-page-row a', '::after')).toBe('none');
  });

  it('draws a separator only between rows that show', async () => {
    const { page } = await pages.open('list');
    expect(await drawn(page, '#link-row', '::before')).toBe('none');
    expect(await drawn(page, '#plain-row', '::before')).toBe('""');
    expect(await drawn(page, '#after-hidden', '::before')).toBe('none');
    expect(await drawn(page, '#after-shown', '::before')).toBe('""');
  });

  it('holds its header and footer closer than a stack holds its groups', async () => {
    const { page } = await pages.open('list');
    const [header, rows, footer, next] = await Promise.all(
      ['#header', '#rows', '#footer', '#filtered'].map((selector) => box(page, selector)),
    );
    const between = next.top - footer.bottom;
    expect(rows.top - header.bottom).toBeLessThan(between);
    expect(footer.top - rows.bottom).toBeLessThan(between);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'list')).toEqual([]);
  });
});
