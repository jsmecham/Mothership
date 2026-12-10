import { readFileSync, readdirSync } from 'node:fs';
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
       * Check one block of declarations: a rule's own, or those written
       * directly inside a block nested in a rule, such as an `@media`.
       *
       * @param {CSSStyleDeclaration} style
       * @param {string} where
       */
      const check = (style, where) => {
        // A shorthand that holds a custom property reads back from the CSSOM
        // as empty longhands, which hides the token from a page's own checks.
        if (style.getPropertyValue('background').includes('var(')) {
          faults.push(`background shorthand holding a custom property: ${where}`);
        }
        for (const property of style) {
          if (style.getPropertyPriority(property)) {
            faults.push(`!important: ${where}`);
          }
          if (/url\(/i.test(style.getPropertyValue(property))) {
            faults.push(`asset URL in ${property}: ${where}`);
          }
        }
      };

      /**
       * @param {CSSRuleList} list
       * @param {string | null} layer
       * @param {string} within The selector of the rule the list is nested in.
       */
      const walk = (list, layer, within) => {
        for (const rule of list) {
          if (rule instanceof CSSImportRule) {
            if (rule.styleSheet) {
              walk(rule.styleSheet.cssRules, layer, within);
            }
          } else if (rule instanceof CSSLayerBlockRule) {
            walk(rule.cssRules, layer ? `${layer}.${rule.name}` : rule.name, within);
          } else if (rule instanceof CSSStyleRule) {
            rules += 1;
            const where = `${rule.selectorText.slice(0, 60)}`;
            if (!layer?.startsWith('mothership.')) {
              faults.push(`outside the layers: ${where}`);
            }
            if (/#[a-z]/i.test(rule.selectorText)) {
              faults.push(`id selector: ${where}`);
            }
            check(rule.style, where);
            walk(rule.cssRules, layer, where);
          } else if (rule instanceof CSSNestedDeclarations) {
            check(rule.style, `${within} (nested)`);
          } else if ('cssRules' in rule) {
            walk(/** @type {CSSGroupingRule} */ (rule).cssRules, layer, within);
          }
        }
      };

      for (const sheet of document.styleSheets) {
        walk(sheet.cssRules, null, '');
      }
      return { rules, faults };
    });

    expect(report.rules).toBeGreaterThan(0);
    expect(report.faults).toEqual([]);
    expect(problems).toEqual([]);
  });

  it('gives Safari the prefixed property beside each that it reads only so', () => {
    for (const name of readdirSync('styles')) {
      const css = readFileSync(`styles/${name}`, 'utf8');
      const plain = css.match(/(?<!-webkit-)user-select:[^;]+;/g) ?? [];
      const prefixed = css.match(/-webkit-user-select:[^;]+;/g) ?? [];
      expect(
        prefixed.map((declaration) => declaration.replace('-webkit-', '')),
        name,
      ).toEqual(plain);
    }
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
