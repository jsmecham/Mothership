import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * The declarations, as text, that the library makes for a selector in an app installed on a
 * phone. No browser a test drives can be told it is installed, so these rules
 * are read from the stylesheet and not seen at work.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 */
function installed(page, selector) {
  return page.evaluate((selector) => {
    let found = '';
    /**
     * @param {CSSRuleList} rules
     * @param {boolean} inside Whether the rules lie within the installed-app query.
     * @param {string} parent The selector of the rule they are nested in.
     */
    const walk = (rules, inside, parent) => {
      for (const rule of rules) {
        const media = rule instanceof CSSMediaRule ? rule.conditionText : '';
        const within = inside || (media.includes('standalone') && media.includes('max-width'));
        const own = rule instanceof CSSStyleRule ? rule.selectorText : parent;
        if (rule instanceof CSSImportRule && rule.styleSheet) {
          walk(rule.styleSheet.cssRules, within, '');
        }
        // Declarations nested in a query belong to the rule the query is nested in.
        const style = 'style' in rule ? /** @type {CSSStyleRule} */ (rule).style : undefined;
        if (style && within && own === selector) {
          found += style.cssText;
        }
        if ('cssRules' in rule) walk(/** @type {CSSGroupingRule} */ (rule).cssRules, within, own);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules, false, '');
    return found;
  }, selector);
}

describe('a tab bar', () => {
  it('sets the section a person is in into its glass, in the accent', async () => {
    const { page, problems } = await pages.open('tab-bar');
    const accent = await style(page, '#add', 'background-color');
    expect(await style(page, '#scheduled', 'color')).toBe(accent);
    expect(await style(page, '#scheduled', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, '#today', 'color')).not.toBe(accent);
    expect(await style(page, '#today', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    // A symbol takes the color of its tab.
    expect(await style(page, '#scheduled svg', 'fill')).toBe(accent);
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
        .locator(`${tab} span`)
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

  it('stays at the top as the page scrolls, with a toolbar beneath it', async () => {
    const { page } = await pages.open('tab-bar');
    const rest = await box(page, '#tabs');
    await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
    const bar = await box(page, '#tabs');
    expect(bar.top).toBe(rest.top);
    const add = await box(page, '#add');
    expect(add.top).toBeGreaterThanOrEqual(bar.bottom);
    expect(add.top).toBeLessThan(bar.bottom + 40);
  });

  it('takes the bottom edge of an app installed on a phone, and the page ends clear of it', async () => {
    const { page } = await pages.open('tab-bar');
    const bar = await installed(page, ':where(.tab-bar)');
    expect(bar).toContain('position: fixed');
    // Free of the top edge, and above the home indicator at the bottom one.
    expect(bar).toMatch(/inset-block: auto [^;]*safe-area-inset-bottom/);
    expect(await installed(page, ':where(body:has(> .tab-bar))')).toMatch(
      /padding-block-end: [^;]*safe-area-inset-bottom/,
    );
    // The toolbar has the top edge to itself.
    expect(await installed(page, ':where(.tab-bar) ~ :where(.toolbar)')).toContain(
      '--tab-bar-size: 0px',
    );
  });

  it('shows where the keyboard is', async () => {
    const { page } = await pages.open('tab-bar', desktop);
    await page.keyboard.press('Tab');
    expect(await style(page, '#today', 'outline-style')).toBe('solid');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'tab-bar')).toEqual([]);
  });
});
