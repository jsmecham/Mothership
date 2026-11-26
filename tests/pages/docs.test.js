import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { readdirSync } from 'node:fs';
import { phone, startPages } from '#support/pages.js';

/** Every docs page, by its path from the repository root. */
const docs = readdirSync('docs', { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.html'))
  .map((path) => `docs/${path.replaceAll('\\', '/')}`)
  .sort();

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** Each address a page links to, and the answer it gave the first page that asked. */
const answers = /** @type {Map<string, Promise<number>>} */ (new Map());

// Each page is checked on its own, so the pages are checked side by side.
describe.concurrent.each(docs)('%s', (path) => {
  /** The page, loaded once for every check that only reads it. */
  /** @type {Awaited<ReturnType<typeof pages.open>>} */
  let opened;

  beforeAll(async () => {
    // It outlasts any one test, so it is closed here and not by a test's hook.
    opened = await pages.open(path, { viewport: { width: 320, height: 800 } }, () => {});
  });

  afterAll(() => opened.context.close());

  it('loads cleanly and fits a viewport from 320 to 1680 wide', async () => {
    const { page, problems } = opened;
    for (const width of [320, 390, 820, 1280, 1680]) {
      await page.setViewportSize({ width, height: 800 });
      const overflows = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(overflows, `${width} wide`).toBe(false);
    }
    expect(problems).toEqual([]);
  });

  // An example is an app of its own, with a toolbar where the site has its header.
  if (!/\/examples\/[^/]+\//.test(path)) {
    it('marks one place in the site navigation as current', async () => {
      const { page } = opened;
      expect(await page.locator('body > .site-header [aria-current]').count()).toBe(1);
    });
  }

  it('links only to pages that exist', async () => {
    const { page } = opened;
    const links = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')]
        .map((link) => /** @type {HTMLAnchorElement} */ (link))
        .filter((link) => link.origin === location.origin)
        .map((link) => link.href.replace(/#.*$/, '')),
    );
    for (const link of new Set(links)) {
      // The pages share most of their links, so each address is asked for once.
      const path = new URL(link).pathname;
      if (!answers.has(path)) {
        answers.set(
          path,
          page.request.get(link).then((response) => response.status()),
        );
      }
      expect(await answers.get(path), link).toBe(200);
    }
  });

  it('fits a phone at the largest text size', async ({ onTestFinished }) => {
    const { page } = await pages.open(path, phone, onTestFinished);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '53px';
    });
    const overflows = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflows).toBe(false);
  });
});

describe('the page for an address that leads nowhere', () => {
  /** An address no file has, a folder deeper than the page itself. */
  const missing = 'docs/nowhere/missing.html';

  it.each([320, 390, 820, 1280, 1680])(
    'loads cleanly and fits a viewport %i wide',
    async (width) => {
      const { page, problems } = await pages.open(missing, { viewport: { width, height: 800 } });
      expect(await page.locator('h1').textContent()).toBe('Page Not Found');
      // The library's root size, so its styles reached the page from this address.
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
        '17px',
      );
      const overflows = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(overflows).toBe(false);
      // The browser reports the one thing that is missing, the address itself.
      expect(problems).toEqual([
        'Failed to load resource: the server responded with a status of 404 (Not Found)',
      ]);
    },
  );

  it('answers with the status of a missing page', async () => {
    const { page } = await pages.open(missing);
    const response = await page.request.get(page.url());
    expect(response.status()).toBe(404);
  });

  it('links only to pages that exist', async () => {
    const { page } = await pages.open(missing);
    const links = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')]
        .map((link) => /** @type {HTMLAnchorElement} */ (link))
        // A link to a place on this page leads to the missing address itself.
        .filter((link) => link.origin === location.origin && link.pathname !== location.pathname)
        .map((link) => link.href.replace(/#.*$/, '')),
    );
    expect(links.length).toBeGreaterThan(0);
    for (const link of new Set(links)) {
      const response = await page.request.get(link);
      expect(response.status(), link).toBe(200);
    }
  });

  it('fits a phone at the largest text size', async () => {
    const { page } = await pages.open(missing);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '53px';
    });
    const overflows = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflows).toBe(false);
  });
});
