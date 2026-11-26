import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** How far the chevron before a summary is turned. */
const turned = (/** @type {import('playwright').Page} */ page, /** @type {string} */ id) =>
  page.evaluate((id) => {
    const summary = /** @type {Element} */ (document.querySelector(`#${id} > summary`));
    return getComputedStyle(summary, '::before').rotate;
  }, id);

describe('a disclosure control', () => {
  it('draws its own chevron before its label, in place of the marker', async () => {
    const { page, problems } = await pages.open('disclosure-control');
    expect(await style(page, '#label', 'list-style-type')).toBe('none');
    const label = await box(page, '#label');
    const words = await box(page, '#label', { text: true });
    expect(words.left).toBeGreaterThan(label.left + 8);
    expect(label.height).toBeGreaterThanOrEqual(44);
    expect(problems).toEqual([]);
  });

  it('points inward while it hides, and down while it shows', async () => {
    const { page } = await pages.open('disclosure-control');
    expect(await turned(page, 'closed')).toBe('-45deg');
    expect(await turned(page, 'open')).toBe('45deg');
    await page.locator('#label').click();
    await expect.poll(() => turned(page, 'closed')).toBe('45deg');
    await expect.poll(() => page.locator('#disclosed').isVisible()).toBe(true);
  });

  it('lines what it discloses up with its label', async () => {
    const { page } = await pages.open('disclosure-control');
    const words = await page.evaluate(() => {
      const summary = /** @type {Element} */ (document.querySelector('#open > summary'));
      const range = document.createRange();
      range.selectNodeContents(summary);
      return range.getBoundingClientRect().left;
    });
    expect(Math.abs((await box(page, '#shown')).left - words)).toBeLessThan(2);
  });

  it('opens with the keyboard', async () => {
    const { page } = await pages.open('disclosure-control');
    await page.locator('#label').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.locator('#closed').getAttribute('open')).not.toBeNull();
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'disclosure-control')).toEqual([]);
  });
});
