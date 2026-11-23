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
    expect(heights).toEqual([44, 44, 44]);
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
