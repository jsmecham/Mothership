import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** How long, in milliseconds, a move is repeated before a transition is given up on. */
const PATIENCE = 20_000;
/** Time for a test that makes two such moves, each repeated for as long as that. */
const busy = { timeout: 60_000 };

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
 * A browser may reveal a page without the transition it was offered, and on a
 * busy machine does so most of the time, so a move is repeated until one runs
 * or the time for it is spent.
 *
 * @param {string} start
 * @param {(page: import('playwright').Page) => Promise<unknown>} move
 */
async function transition(start, move) {
  const deadline = Date.now() + PATIENCE;
  do {
    const types = await reveal(start, move);
    if (types) {
      return types;
    }
  } while (Date.now() < deadline);
  return null;
}

describe('moving between pages', busy, () => {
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

describe('a link that says which way it travels', busy, () => {
  /** Make a move, then wait for the page it leads to and forget what it showed. */
  const arrive = async (
    /** @type {import('playwright').Page} */ page,
    /** @type {string} */ selector,
    /** @type {string} */ ends,
  ) => {
    await page.click(selector);
    await page.waitForFunction(
      (ends) => 'revealed' in window && location.pathname.endsWith(ends),
      ends,
    );
    await page.evaluate(() => Reflect.deleteProperty(window, 'revealed'));
  };

  it('presents a page, which rises where the folders say it would dissolve', async () => {
    expect(await transition('detail.html', (page) => page.click('#present-other'))).toEqual([
      'present',
    ]);
  });

  it('dismisses a presented page when the browser or its back button goes back', async () => {
    const browser = await transition('detail.html', async (page) => {
      await arrive(page, '#present-other', 'other.html');
      await page.goBack();
    });
    expect(browser).toEqual(['dismiss']);

    const button = await transition('detail.html', async (page) => {
      await arrive(page, '#present-other', 'other.html');
      await page.click('.toolbar .back');
    });
    expect(button).toEqual(['dismiss']);
  });

  it('pushes between neighbors when told to, and pops on the way back', async () => {
    expect(await transition('detail.html', (page) => page.click('#push-other'))).toEqual(['push']);
    const back = await transition('detail.html', async (page) => {
      await arrive(page, '#push-other', 'other.html');
      await page.goBack();
    });
    expect(back).toEqual(['pop']);
  });

  it('does not travel when told to dissolve, where the folders say it would pop', async () => {
    expect(await transition('detail.html', (page) => page.click('#plain-index'))).toEqual([]);
  });
});

describe("a bar's back button", busy, () => {
  it('leads to the page above when no page came before', async () => {
    const { page } = await pages.open('tests/fixtures/navigation/detail.html', desktop);
    const back = page.locator('.toolbar .back');
    expect(await back.textContent()).toBe('Up');
    expect(await back.getAttribute('href')).toBe('index.html');
  });

  it('goes on as if it remembered nothing where the tab holds what it cannot read', async () => {
    const { page, problems } = await pages.open('tests/fixtures/navigation/detail.html', desktop);
    await page.evaluate(() => {
      for (const key of ['titles', 'declared', 'arrived']) {
        sessionStorage.setItem(`mothership-navigation-${key}`, '{');
      }
    });
    await page.click('#to-other');
    await page.waitForURL('**/other.html');
    await expect.poll(() => page.locator('.toolbar .back').textContent()).toBe('detail');
    // The browser may decline the transition itself; nothing the behavior read may throw.
    expect(problems.filter((problem) => /JSON|SyntaxError/.test(problem))).toEqual([]);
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
