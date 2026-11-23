import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { readdirSync, readFileSync } from 'node:fs';
import { startPages } from '#support/pages.js';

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

describe.each(docs)('%s', (path) => {
  it.each([320, 390, 1280])('loads cleanly and fits a viewport %i wide', async (width) => {
    const { page, problems } = await pages.open(path, { viewport: { width, height: 800 } });
    const overflows = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflows).toBe(false);
    expect(problems).toEqual([]);
  });

  it('marks one place in the site navigation as current', async () => {
    const { page } = await pages.open(path);
    expect(await page.locator('nav[aria-label="Site"] [aria-current]').count()).toBe(1);
  });

  it('links only to pages that exist', async () => {
    const { page } = await pages.open(path);
    const links = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')]
        .map((link) => /** @type {HTMLAnchorElement} */ (link))
        .filter((link) => link.origin === location.origin)
        .map((link) => link.href.replace(/#.*$/, '')),
    );
    for (const link of new Set(links)) {
      const response = await page.request.get(link);
      expect(response.status(), link).toBe(200);
    }
  });

  it('fits a phone at the largest text size', async () => {
    const { page } = await pages.open(path);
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

  it.each([320, 390, 1280])('loads cleanly and fits a viewport %i wide', async (width) => {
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
  });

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

describe('the to-do example page', () => {
  it('shows the markup, styles and JavaScript the overview runs', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replace(/\s+/g, ' ').replace(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/example.html').match(new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`)) ??
        [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    const [stage = ''] =
      read('docs/index.html').match(
        /^( *)<div class="playground-stage stack">[\s\S]*?\n\1<\/div>/m,
      ) ?? [];

    expect(stage).not.toBe('');
    expect(shape(shown('example-markup'))).toBe(shape(stage));
    expect(shown('example-javascript').trim()).toBe(read('docs/docs.js').trim());
    expect(read('docs/docs.css')).toContain(shown('example-styles').trim());
  });
});
