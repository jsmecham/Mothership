import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, phone, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * How many elements the browser matches against the stylesheet again because
 * of one change to a page, read from its own account of the work.
 *
 * @param {import('playwright').BrowserContext} context
 * @param {import('playwright').Page} page
 * @param {() => void} change
 */
async function restyled(context, page, change) {
  const client = await context.newCDPSession(page);
  /** @type {Array<{ name?: string, args?: { elementCount?: number } }>} */
  const events = [];
  client.on('Tracing.dataCollected', (collected) => {
    events.push(.../** @type {typeof events} */ (/** @type {unknown} */ (collected.value)));
  });
  // The page is at rest before the change, so the work counted is the change's:
  // laid out, and past the frame that follows, where the browser restyles what
  // a scroll timeline drives once the page's scroll range has changed.
  await page.evaluate(
    () =>
      new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      }),
  );
  await client.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['devtools.timeline'] },
  });
  await page.evaluate(change);
  await page.evaluate(() => document.body.offsetWidth);
  await new Promise((done) => {
    client.once('Tracing.tracingComplete', done);
    void client.send('Tracing.end');
  });
  await client.detach();
  return events
    .filter((event) => event.name === 'UpdateLayoutTree')
    .reduce((count, event) => count + (event.args?.elementCount ?? 0), 0);
}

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

  for (const [window, options, shown] of /** @type {const} */ ([
    ['a narrow window', phone, false],
    ['a wide window', desktop, false],
    ['a wide window with its sidebar in view', desktop, true],
  ])) {
    it(`matches little of a page again when something is put into it, in ${window}`, async () => {
      const { context, page } = await pages.open('sidebar-with-tab-bar', options);
      // A page of some size under the sidebar, the tab bar and the toolbar: a
      // list of rows that open with an icon and close with a value or a
      // switch, and a word deep in the page.
      const elements = await page.evaluate((shown) => {
        const list = document.createElement('ul');
        list.className = 'list';
        for (let index = 0; index < 40; index += 1) {
          const row = document.createElement('li');
          const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          const name = document.createElement('span');
          name.textContent = `Row ${index}`;
          const end = document.createElement(index % 2 ? 'input' : 'span');
          if (end instanceof HTMLInputElement) {
            end.type = 'checkbox';
            end.setAttribute('switch', '');
            end.setAttribute('role', 'switch');
            end.setAttribute('aria-label', `Row ${index}`);
          } else {
            end.className = 'detail';
            end.textContent = 'Value';
          }
          row.append(icon, name, end);
          list.append(row);
        }
        const word = document.createElement('span');
        word.id = 'word';
        word.textContent = 'One';
        const sentence = document.createElement('p');
        sentence.append('A word: ', word);
        const section = document.createElement('section');
        section.append(list, sentence);
        document.querySelector('main')?.append(section);
        if (shown) {
          for (const button of document.querySelectorAll('.sidebar-toggle')) {
            button.setAttribute('aria-expanded', 'true');
          }
        }
        return document.querySelectorAll('*').length;
      }, shown);
      expect(elements).toBeGreaterThan(200);
      // The root, the body, the toolbar and a sidebar in view ask what the
      // page holds, and a few parts of the last two follow from the answer.
      // Nothing else on the page is matched again, however large the page.
      const few = shown ? 16 : 8;
      const inserted = await restyled(context, page, () => {
        document.getElementById('word')?.after(document.createElement('i'));
      });
      expect(inserted).toBeGreaterThan(0);
      expect(inserted).toBeLessThanOrEqual(few);
      const replaced = await restyled(context, page, () => {
        const word = document.getElementById('word');
        if (word) {
          word.textContent = 'Another';
        }
      });
      expect(replaced).toBeLessThanOrEqual(few);
      const emptied = await restyled(context, page, () => {
        document.querySelector('main > section > p')?.replaceChildren();
      });
      expect(emptied).toBeLessThanOrEqual(few);
    });
  }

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
