import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * Open a page and make one move from it, then report the types the arriving
 * page's transition carried once every listener had its say, or null if the
 * browser revealed the page without a transition.
 *
 * @param {string} start
 * @param {(page: import('playwright').Page) => Promise<unknown>} move
 * @returns {Promise<string[] | null>}
 */
async function reveal(start, move) {
  const { context, page } = await pages.open(`tests/fixtures/navigation/${start}`, desktop);
  await context.addInitScript(() => {
    addEventListener('pagereveal', (event) => {
      const transition = event.viewTransition;
      if (!transition) {
        Object.assign(window, { revealed: null });
        return;
      }
      setTimeout(() => Object.assign(window, { revealed: [...transition.types] }));
    });
  });
  // A browser transitions only from a page it has already shown.
  await page.reload();
  await page.waitForFunction(() => 'revealed' in window);
  await page.evaluate(() => Reflect.deleteProperty(window, 'revealed'));
  await move(page);
  await page.waitForFunction(() => 'revealed' in window);
  const types = await page.evaluate(() => /** @type {any} */ (window).revealed);
  await context.close();
  return types;
}

/**
 * A browser may reveal a page without the transition it was offered, so a move
 * is repeated until one runs.
 *
 * @param {string} start
 * @param {(page: import('playwright').Page) => Promise<unknown>} move
 */
async function transition(start, move) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const types = await reveal(start, move);
    if (types) return types;
  }
  return null;
}

describe('moving between pages', () => {
  it('pushes when going from an index to a page beneath it', async () => {
    expect(await transition('index.html', (page) => page.click('#to-detail'))).toEqual(['push']);
  });

  it('pops when coming back to the index', async () => {
    expect(await transition('detail.html', (page) => page.click('#to-index'))).toEqual(['pop']);
  });

  it('pops when the browser goes back', async () => {
    const types = await transition('index.html', async (page) => {
      await page.click('#to-detail');
      await page.waitForFunction(() => 'revealed' in window);
      await page.evaluate(() => Reflect.deleteProperty(window, 'revealed'));
      await page.goBack();
    });
    expect(types).toEqual(['pop']);
  });

  it('dissolves between neighbors', async () => {
    expect(await transition('detail.html', (page) => page.click('#to-other'))).toEqual([]);
  });
});
