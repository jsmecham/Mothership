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

describe("a bar's back button", () => {
  it('leads to the page above when no page came before', async () => {
    const { page } = await pages.open('tests/fixtures/navigation/detail.html', desktop);
    const back = page.locator('.toolbar .back');
    expect(await back.textContent()).toBe('Up');
    expect(await back.getAttribute('href')).toBe('index.html');
  });

  it('names the page before this one and returns to it', async () => {
    const { page } = await pages.open('tests/fixtures/navigation/detail.html', desktop);
    await page.click('#to-other');
    await page.waitForURL('**/other.html');
    const back = page.locator('.toolbar .back');
    await expect.poll(() => back.textContent()).toBe('detail');

    const entries = () => page.evaluate(() => [navigation.currentEntry?.index, history.length]);
    const [index, length] = await entries();
    await back.click();
    await page.waitForURL('**/detail.html');
    // Going back shortens the way forward; it adds no page to the history.
    expect(await entries()).toEqual([Number(index) - 1, length]);
  });

  it('pops when it goes back', async () => {
    const types = await transition('detail.html', async (page) => {
      await page.click('#to-other');
      await page.waitForFunction(
        () => 'revealed' in window && location.pathname.endsWith('other.html'),
      );
      await page.evaluate(() => Reflect.deleteProperty(window, 'revealed'));
      await page.click('.toolbar .back');
    });
    expect(types).toEqual(['pop']);
  });
});

describe('a link to a place on the same page', () => {
  it('travels there smoothly only once the page has opened', async () => {
    const { context, page } = await pages.open('tests/fixtures/navigation/index.html', desktop);
    await context.addInitScript(() => {
      addEventListener('DOMContentLoaded', () => {
        Object.assign(window, {
          opening: getComputedStyle(document.documentElement).scrollBehavior,
        });
      });
    });
    await page.goto(`${page.url()}#to-other`);
    await page.reload();
    expect(await page.evaluate(() => /** @type {any} */ (window).opening)).toBe('auto');
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior))
      .toBe('smooth');
  });

  it('jumps where motion is reduced', async () => {
    const { page } = await pages.open('tests/fixtures/navigation/index.html', {
      ...desktop,
      reducedMotion: 'reduce',
    });
    await page.waitForTimeout(200);
    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
    ).toBe('auto');
  });
});
