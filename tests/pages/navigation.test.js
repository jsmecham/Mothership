import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, startPages, style } from '#support/pages.js';
import { directionOf } from '../../behaviors/navigation.js';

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
 * Chrome reveals a page without the transition it was offered where the page's
 * stylesheet is the last thing to arrive, as it can be on a busy machine, so a
 * move is repeated until one runs or the time for it is spent.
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

describe('the way a move travels, by its two addresses', () => {
  /**
   * @param {[string, string][]} moves
   */
  const directions = (moves) =>
    moves.map(([from, to]) =>
      directionOf(new URL(from, 'https://site.example'), new URL(to, 'https://site.example')),
    );

  it('pushes beneath an index page and pops back to it', () => {
    expect(
      directions([
        ['/lists/', '/lists/today.html'],
        ['/lists/index.html', '/lists/today/items.html'],
        ['/lists/today.html', '/lists/'],
        ['/', '/lists'],
      ]),
    ).toEqual(['push', 'push', 'pop', 'push']);
  });

  it('pushes beneath a page whose address has no trailing slash, and pops back to it', () => {
    expect(
      directions([
        ['/lists', '/lists/today'],
        ['/lists?day=1', '/lists/today/items?run=2'],
        ['/lists.html', '/lists/today.html'],
        ['/lists/today', '/lists'],
        ['/lists/today/items', '/lists'],
      ]),
    ).toEqual(['push', 'push', 'push', 'pop', 'pop']);
  });

  it('names no way between neighbors, a page and itself, or a name another only begins with', () => {
    expect(
      directions([
        ['/lists/today', '/lists/tomorrow'],
        ['/lists', '/albums'],
        ['/lists', '/lists?day=1'],
        ['/lists', '/listsome/today'],
        ['/lists/', '/lists/index.html'],
      ]),
    ).toEqual([null, null, null, null, null]);
  });
});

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

  it('runs the transition each time the JavaScript arrives after the styles', async () => {
    for (let move = 0; move < 5; move++) {
      const types = await reveal('index.html', async (page) => {
        await page.route('**/mothership.js', async (route) => {
          // Nothing is drawn until the JavaScript arrives, so no frame is waited on.
          await page.waitForFunction(() => document.styleSheets.length === 1, null, {
            polling: 20,
          });
          await route.continue();
        });
        await page.click('#to-detail');
      });
      expect(types).toEqual(['push']);
    }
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

describe('a navigation stack', () => {
  const STACK = 'tests/fixtures/navigation/stack';

  /**
   * Open a page of the stack, mark its document, and note each page set in it:
   * the way the move said it travels, the way its transition does, and whether
   * the page was one kept from before.
   *
   * @param {string} start
   */
  async function openStack(start) {
    const opened = await pages.open(`${STACK}/${start}`, desktop);
    await opened.page.evaluate(() => {
      /** @type {unknown[]} */
      const arrivals = [];
      Object.assign(window, { marked: true, arrivals });
      document.addEventListener('arrive', (event) => {
        const { direction, restored } = /** @type {CustomEvent} */ (event).detail;
        const travels = ['push', 'pop', 'present', 'dismiss'].filter((type) =>
          document.documentElement.matches(`:active-view-transition-type(${type})`),
        );
        arrivals.push({
          page: document.querySelector('h1')?.textContent,
          direction,
          restored,
          travels,
        });
      });
    });
    return opened;
  }

  /**
   * Make a move and wait until a page has been set down for it.
   *
   * @param {import('playwright').Page} page
   * @param {() => Promise<unknown>} move
   */
  async function arrive(page, move) {
    const count = () => page.evaluate(() => /** @type {any} */ (window).arrivals.length);
    const before = await count();
    await move();
    await expect.poll(count).toBe(before + 1);
    return page.evaluate(() => /** @type {any} */ (window).arrivals.at(-1));
  }

  /** @param {import('playwright').Page} page */
  const marked = (page) => page.evaluate(() => 'marked' in window);

  it('sets a page of the stack in the document a person is in', async () => {
    const { page, problems } = await openStack('index.html');
    const arrival = await arrive(page, () => page.click('#to-detail'));
    expect(arrival).toEqual({
      page: 'detail',
      direction: 'push',
      restored: false,
      travels: ['push'],
    });
    expect(await marked(page)).toBe(true);
    expect(page.url()).toMatch(/stack\/detail\.html$/);
    expect(await page.title()).toBe('Navigation stack: detail');
    expect(await page.getAttribute('body', 'class')).toBe('page-detail');
    expect(await page.locator('h1').count()).toBe(1);
    expect(problems).toEqual([]);
  });

  it('sets a page down again as it was left', async () => {
    const { page, problems } = await openStack('index.html');
    await page.fill('#note', 'as it was');
    await page.evaluate(() => scrollTo(0, 240));
    await arrive(page, () => page.evaluate(() => void navigation.navigate('detail.html')));
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(await page.inputValue('#note')).toBe('');

    const back = await arrive(page, () => page.goBack());
    expect(back).toEqual({ page: 'index', direction: 'pop', restored: true, travels: ['pop'] });
    expect(await page.inputValue('#note')).toBe('as it was');
    expect(await page.evaluate(() => scrollY)).toBe(240);

    // The page left by going back is kept too, for the way forward.
    const forward = await arrive(page, () => page.evaluate(() => void navigation.forward()));
    expect(forward).toEqual({
      page: 'detail',
      direction: 'push',
      restored: true,
      travels: ['push'],
    });
    expect(await marked(page)).toBe(true);
    expect(problems).toEqual([]);
  });

  it('travels the way a link says, and retraces it', async () => {
    const { page } = await openStack('detail.html');
    const there = await arrive(page, () => page.click('#present-other'));
    expect(there).toMatchObject({ page: 'other', direction: 'present', travels: ['present'] });
    const back = await arrive(page, () => page.goBack());
    expect(back).toMatchObject({ page: 'detail', direction: 'dismiss', travels: ['dismiss'] });
    const again = await arrive(page, () => page.goForward());
    expect(again).toMatchObject({ page: 'other', direction: 'present', travels: ['present'] });
  });

  it('holds a toolbar that says so, and moves its back button and title by themselves', async () => {
    const { page } = await openStack('index.html');
    expect(await style(page, '.toolbar', 'view-transition-name')).toBe('toolbar-held');
    expect(await style(page, '.toolbar .title', 'view-transition-name')).toBe('toolbar-title');
    await page.evaluate(() => {
      document.addEventListener('arrive', () => {
        const held = document.documentElement.matches(':active-view-transition-type(held)');
        void document.activeViewTransition?.ready.then(() => {
          const parts = document
            .getAnimations()
            .map((animation) => /** @type {KeyframeEffect} */ (animation.effect).pseudoElement);
          Object.assign(window, { moved: { held, parts } });
        });
      });
    });
    await page.click('#to-detail');
    await page.waitForFunction(() => 'moved' in window);
    const { held, parts } = await page.evaluate(() => /** @type {any} */ (window).moved);
    expect(held).toBe(true);
    expect(parts).toContain('::view-transition-group(toolbar-held)');
    expect(parts).toContain('::view-transition-new(toolbar-back)');
    expect(parts).toContain('::view-transition-old(toolbar-title)');
    expect(parts).toContain('::view-transition-new(toolbar-title)');
  });

  it('leaves a toolbar that does not say so to move with its page', async () => {
    const { page } = await pages.open('tests/fixtures/navigation/detail.html', desktop);
    expect(await style(page, '.toolbar', 'view-transition-name')).toBe('none');
    expect(await style(page, '.toolbar .title', 'view-transition-name')).toBe('none');
  });

  it('holds no toolbar under reduced motion', async () => {
    const { page } = await pages.open(`${STACK}/detail.html`, {
      ...desktop,
      reducedMotion: 'reduce',
    });
    expect(await style(page, '.toolbar', 'view-transition-name')).toBe('none');
  });

  it('dissolves between neighbors', async () => {
    const { page } = await openStack('detail.html');
    const arrival = await arrive(page, () => page.click('#to-other'));
    expect(arrival).toMatchObject({ page: 'other', direction: null, travels: [] });
  });

  it("points a bar's back button at the page before, which it pops to", async () => {
    const { page } = await openStack('detail.html');
    await arrive(page, () => page.click('#to-other'));
    const back = page.locator('.toolbar .back');
    expect(await back.textContent()).toBe('detail');

    const entries = () => page.evaluate(() => [navigation.currentEntry?.index, history.length]);
    const [index, length] = await entries();
    const arrival = await arrive(page, () => back.click());
    expect(arrival).toMatchObject({ page: 'detail', direction: 'pop', restored: true });
    expect(await entries()).toEqual([Number(index) - 1, length]);
    expect(await marked(page)).toBe(true);
  });

  it('leaves a move within the page to the browser', async () => {
    const { page } = await openStack('index.html');
    await page.click('#to-place');
    await page.waitForURL('**/index.html#place');
    expect(await page.evaluate(() => /** @type {any} */ (window).arrivals)).toEqual([]);
    expect(await page.locator('h1').textContent()).toBe('index');
  });

  it('loads a document for an address outside the stack', async () => {
    const { page } = await openStack('index.html');
    await page.click('#to-outside');
    await page.waitForURL('**/navigation/index.html');
    await expect.poll(() => marked(page)).toBe(false);
  });

  it('loads a document for an address that has no page', async () => {
    const { page } = await openStack('index.html');
    await page.click('#to-nowhere');
    await expect.poll(() => page.title()).toBe('Page Not Found · Mothership');
    expect(page.url()).toMatch(/stack\/nowhere\.html$/);
    expect(await marked(page)).toBe(false);
  });

  it('loads a document where a page names no stack', async () => {
    const { page } = await pages.open('tests/fixtures/navigation/index.html', desktop);
    await page.evaluate(() => Object.assign(window, { marked: true }));
    await page.click('#to-detail');
    await page.waitForURL('**/navigation/detail.html');
    await expect.poll(() => marked(page)).toBe(false);
  });
});
