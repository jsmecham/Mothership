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
  it.each([320, 390, 820, 1280, 1680])(
    'loads cleanly and fits a viewport %i wide',
    async (width) => {
      const { page, problems } = await pages.open(path, { viewport: { width, height: 800 } });
      const overflows = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(overflows).toBe(false);
      expect(problems).toEqual([]);
    },
  );

  // An example is an app of its own, with a toolbar where the site has its header.
  if (!/\/examples\/[^/]+\//.test(path)) {
    it('marks one place in the site navigation as current', async () => {
      const { page } = await pages.open(path);
      expect(await page.locator('body > .site-header [aria-current]').count()).toBe(1);
    });
  }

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

describe('the overview', () => {
  it('holds its header back until the logotype has scrolled away', async () => {
    const { page } = await pages.open('docs/index.html');
    const shown = () =>
      page.evaluate(() => {
        const header = /** @type {Element} */ (document.querySelector('body > .site-header'));
        const style = getComputedStyle(header);
        return style.visibility === 'visible' && Number(style.opacity) === 1;
      });
    expect(await shown()).toBe(false);
    // The header takes no room while it waits: the logotype opens the page.
    expect(
      await page.evaluate(() => document.querySelector('main')?.getBoundingClientRect().top),
    ).toBe(0);

    await page.evaluate(() => {
      const hero = /** @type {Element} */ (document.querySelector('.hero'));
      scrollTo({ top: hero.getBoundingClientRect().bottom + scrollY + 8, behavior: 'instant' });
    });
    await expect.poll(shown).toBe(true);
  });
});

describe('a link to a place on a docs page', () => {
  it('travels there smoothly', async () => {
    const { page } = await pages.open('docs/get-started.html');
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior))
      .toBe('smooth');
  });
});

describe('a wide viewport', () => {
  /**
   * The left and right of each element matched, in order.
   *
   * @param {string} path
   * @param {number} width
   * @param {string[]} selectors
   */
  const edges = async (path, width, selectors) => {
    const { page } = await pages.open(path, { viewport: { width, height: 900 } });
    return page.evaluate(
      (selectors) =>
        selectors.map((selector) => {
          const box = /** @type {Element} */ (
            document.querySelector(selector)
          ).getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top };
        }),
      selectors,
    );
  };

  it("sets a page's contents beside its column, and above it on a phone", async () => {
    const selectors = ['main > section', 'main > .contents'];
    const [column, contents] = await edges('docs/get-started.html', 1440, selectors);
    expect(contents.left).toBeGreaterThanOrEqual(column.right);
    expect(contents.top).toBeLessThan(200);
    // The column keeps its place in the middle of the window.
    expect(column.left).toBeCloseTo(1440 - column.right, 0);

    const [narrow, above] = await edges('docs/get-started.html', 390, selectors);
    expect(above.left).toBe(narrow.left);
    expect(above.top).toBeGreaterThan(narrow.top);
  });

  it("sets the overview's playground beside its options", async () => {
    const selectors = ['.playground-options', '.playground-stage'];
    const [options, stage] = await edges('docs/index.html', 1440, selectors);
    expect(stage.left).toBeGreaterThanOrEqual(options.right);

    const [narrow, below] = await edges('docs/index.html', 390, selectors);
    expect(below.top).toBeGreaterThan(narrow.top);
    expect(below.left).toBeLessThan(narrow.right);
  });
});

describe('the Reminders example', () => {
  const home = 'docs/examples/reminders/index.html';

  it('opens a list and returns by the back button, which names where it leads', async () => {
    const { page, problems } = await pages.open(home);
    await page.getByRole('link', { name: 'Today' }).click();
    await page.waitForURL('**/today.html');
    const back = page.locator('.toolbar .back');
    await expect.poll(() => back.textContent()).toBe('Lists');

    const index = () => page.evaluate(() => navigation.currentEntry?.index);
    const before = Number(await index());
    await back.click();
    await page.waitForURL('**/index.html');
    expect(await index()).toBe(before - 1);
    // A browser may reveal a page without the transition it was offered, and
    // says so; the move itself still happens.
    expect(problems.filter((problem) => !problem.includes('Transition was aborted'))).toEqual([]);
  });

  it('adds a reminder named in its sheet', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    await page.getByRole('button', { name: 'New' }).click();
    await page.getByRole('textbox', { name: 'Reminder' }).fill('Water the plants');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect
      .poll(() => page.locator('#reminders li').last().textContent())
      .toContain('Water the plants');
    // The sheet leaves with its own motion before it closes.
    await expect.poll(() => page.locator('dialog[open]').count()).toBe(0);
  });

  it('leads back to the examples from its first page', async () => {
    const { page } = await pages.open(home);
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/docs/examples/index.html');
  });
});
