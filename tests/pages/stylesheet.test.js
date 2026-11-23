import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('the stylesheet', () => {
  it('keeps to the rules that let a page override it', async () => {
    const { page, problems } = await pages.open('stylesheet');
    const report = await page.evaluate(() => {
      /** @type {string[]} */
      const faults = [];
      let rules = 0;

      /**
       * @param {CSSRuleList} list
       * @param {string | null} layer
       */
      const walk = (list, layer) => {
        for (const rule of list) {
          if (rule instanceof CSSImportRule) {
            if (rule.styleSheet) walk(rule.styleSheet.cssRules, layer);
          } else if (rule instanceof CSSLayerBlockRule) {
            walk(rule.cssRules, layer ? `${layer}.${rule.name}` : rule.name);
          } else if (rule instanceof CSSStyleRule) {
            rules += 1;
            const where = `${rule.selectorText.slice(0, 60)}`;
            if (!layer?.startsWith('mothership.')) faults.push(`outside the layers: ${where}`);
            if (/#[a-z]/i.test(rule.selectorText)) faults.push(`id selector: ${where}`);
            for (const property of rule.style) {
              if (rule.style.getPropertyPriority(property)) faults.push(`!important: ${where}`);
              if (/url\(/i.test(rule.style.getPropertyValue(property))) {
                faults.push(`asset URL in ${property}: ${where}`);
              }
            }
            walk(rule.cssRules, layer);
          } else if ('cssRules' in rule) {
            walk(/** @type {CSSGroupingRule} */ (rule).cssRules, layer);
          }
        }
      };

      for (const sheet of document.styleSheets) walk(sheet.cssRules, null);
      return { rules, faults };
    });

    expect(report.rules).toBeGreaterThan(0);
    expect(report.faults).toEqual([]);
    expect(problems).toEqual([]);
  });

  it('declares its layers in the order a page relies on', async () => {
    const { page } = await pages.open('stylesheet');
    const order = await page.evaluate(() => {
      const [first] = document.styleSheets[0].cssRules;
      return first instanceof CSSLayerStatementRule ? [...first.nameList] : [];
    });
    expect(order).toEqual([
      'mothership.tokens',
      'mothership.base',
      'mothership.components',
      'mothership.utilities',
    ]);
  });
});
