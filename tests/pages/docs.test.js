import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { phone, startPages, violations } from '#support/pages.js';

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

  // The overview introduces the library in three scenes rather than sections to look up.
  if (path !== 'docs/index.html') {
    it('lists its sections under "On this page" in their order, where it has three or more', async () => {
      const sections = await opened.page
        .locator('main > section[id]')
        .evaluateAll((all) => all.map((section) => `#${section.id}`));
      const listed = await opened.page
        .locator('nav[aria-label="On this page"] a')
        .evaluateAll((all) => all.map((link) => link.getAttribute('href')));
      expect(listed).toEqual(sections.length >= 3 || listed.length ? sections : []);
    });
  }

  if (path.startsWith('docs/components/') && !path.endsWith('/index.html')) {
    it('sets its sections in the order of the alphabet, after one on what they all share', async () => {
      const names = await opened.page.locator('nav[aria-label="On this page"] a').allTextContents();
      const [first = ''] = names;
      const components = first.startsWith('Every ') ? names.slice(1) : names;
      expect(components).toEqual([...components].sort((one, other) => one.localeCompare(other)));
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

  for (const scheme of /** @type {const} */ (['light', 'dark'])) {
    for (const contrast of /** @type {const} */ (['no-preference', 'more'])) {
      const which =
        contrast === 'more' ? `${scheme} appearance with more contrast` : `${scheme} appearance`;
      it(`passes the accessibility checker in the ${which}`, async ({ onTestFinished }) => {
        const { page } = await pages.open(
          path,
          { ...phone, colorScheme: scheme, contrast },
          onTestFinished,
        );
        expect(await violations(page)).toEqual([]);
      });
    }
  }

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

describe('the pages read in order', () => {
  /** The page a page's pager leads to, by the relation its link names. */
  const follow = (/** @type {string} */ path, /** @type {'next' | 'prev'} */ relation) => {
    const [, href] =
      new RegExp(`href="([^"]+)" rel="${relation}"`).exec(readFileSync(path, 'utf8')) ?? [];
    return href ? join(dirname(path), href).replaceAll('\\', '/') : null;
  };

  it('run from Get Started to Brand through every section the site navigation names, and back', () => {
    /** @type {string[]} */
    const read = [];
    for (let path = /** @type {string | null} */ ('docs/get-started.html'); path;) {
      read.push(path);
      const next = follow(path, 'next');
      if (next) {
        expect(follow(next, 'prev')).toBe(path);
      }
      path = next;
    }
    const sections = [
      ...readFileSync('docs/brand.html', 'utf8').matchAll(
        /<nav aria-label="Site">([\s\S]*?)<\/nav>/g,
      ),
    ]
      .flatMap(([, links = '']) => [...links.matchAll(/href="([^"]+)"/g)])
      .map(([, href = '']) => join('docs', href));
    expect(read.filter((path) => sections.includes(path))).toEqual(sections);
    expect(read.at(-1)).toBe('docs/brand.html');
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

  it.each(['light', 'dark'])(
    'passes the accessibility checker in the %s appearance',
    async (scheme) => {
      const { page } = await pages.open(missing, {
        ...phone,
        colorScheme: /** @type {'light' | 'dark'} */ (scheme),
      });
      expect(await violations(page)).toEqual([]);
    },
  );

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

describe('a code sample in the docs', () => {
  const page = 'docs/examples/reminders.html';

  /** The text of each colored token in a sample, by its kind. */
  const tokens = (/** @type {import('playwright').Page} */ view, /** @type {string} */ id) =>
    view.evaluate((id) => {
      /** @type {Record<string, string[]>} */
      const found = {};
      for (const [name, highlight] of CSS.highlights) {
        for (const range of highlight) {
          if (!(range instanceof Range) || range.startContainer.parentElement?.id !== id) {
            continue;
          }
          (found[name.replace('code-', '')] ??= []).push(range.toString());
        }
      }
      return found;
    }, id);

  it('colors the tags, names and values of markup, and leaves its words alone', async () => {
    const { page: view, problems } = await pages.open(page);
    const found = await tokens(view, 'reminders-markup');
    expect(found.tag).toContain('<header');
    expect(found.tag).toContain('</header');
    expect(found.attribute).toContain('class');
    expect(found.string).toContain('"toolbar"');
    // What a tag holds is the page's own text, whatever is written in it.
    expect(Object.values(found).flat()).not.toContain('Lists');
    expect(found.keyword).toBeUndefined();
    expect(problems).toEqual([]);
  });

  it('colors the comments, properties and values of styles', async () => {
    const { page: view } = await pages.open(page);
    const found = await tokens(view, 'reminders-styles');
    expect(found.comment?.[0]).toMatch(/^\/\* The Reminders example's own styles/);
    expect(found.attribute).toContain('padding');
    expect(found.attribute).toContain('anchor-name');
    expect(found.number).toContain('1.15rem');
    // A pseudo-class follows a colon as a value does, and is no property.
    expect(found.attribute).not.toContain('label');
  });

  it('colors the comments, words and strings of JavaScript', async () => {
    const { page: view } = await pages.open(page);
    const found = await tokens(view, 'reminders-javascript');
    expect(found.comment?.[0]).toMatch(/^\/\/ The Reminders example's own JavaScript/);
    expect(found.keyword).toContain('const');
    expect(found.keyword).toContain('function');
    expect(found.string).toContain("'reminders'");
    // A word inside a comment or a string is part of it.
    expect(found.keyword).not.toContain('the');
  });

  it('leaves a sample as it is written, and one in no language uncolored', async () => {
    const { page: view } = await pages.open(page);
    expect(await view.locator('#reminders-markup').evaluate((code) => code.children.length)).toBe(
      0,
    );
    const listing = await view.evaluate(() => {
      const code = [...document.querySelectorAll('pre > code')].find((sample) =>
        sample.textContent?.startsWith('reminders/'),
      );
      return [...CSS.highlights.values()].some((highlight) =>
        [...highlight].some(
          (range) => range instanceof Range && code?.contains(range.startContainer),
        ),
      );
    });
    expect(listing).toBe(false);
  });

  it.each(['light', 'dark'])('keeps every color legible on the sample in %s', async (scheme) => {
    const { page: view } = await pages.open(page, {
      ...phone,
      colorScheme: /** @type {'light' | 'dark'} */ (scheme),
    });
    const ratios = await view.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = /** @type {CanvasRenderingContext2D} */ (
        canvas.getContext('2d', { willReadFrequently: true })
      );
      /** Lay colors over one another and read the result as linear light. */
      const luminance = (/** @type {string[]} */ ...colors) => {
        context.clearRect(0, 0, 1, 1);
        for (const color of colors) {
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
        }
        const [r = 0, g = 0, b = 0] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
          const part = value / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const code = /** @type {Element} */ (document.querySelector('#reminders-markup'));
      const surface = luminance(
        getComputedStyle(document.body).backgroundColor,
        getComputedStyle(/** @type {Element} */ (code.parentElement)).backgroundColor,
      );
      return ['comment', 'tag', 'attribute', 'string', 'number'].map((kind) => {
        const ink = luminance(getComputedStyle(code, `::highlight(code-${kind})`).color);
        const [light, dark] = ink > surface ? [ink, surface] : [surface, ink];
        return [kind, (light + 0.05) / (dark + 0.05)];
      });
    });
    for (const [kind, ratio] of ratios) {
      expect(ratio, String(kind)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
