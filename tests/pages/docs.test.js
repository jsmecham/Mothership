import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { readdirSync, readFileSync } from 'node:fs';
import { startPages, style } from '#support/pages.js';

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

describe("the overview's playground", () => {
  it("runs the Reminders example's own styles and JavaScript", async () => {
    const { page, problems } = await pages.open('docs/index.html');
    const stage = page.locator('.playground-stage');
    await stage.getByRole('button', { name: 'New Reminder' }).click();
    await stage.getByRole('textbox', { name: 'Title' }).fill('Water the plants');
    await stage.getByRole('button', { name: 'Add' }).click();
    await expect
      .poll(() => stage.locator('#reminders').textContent())
      .toContain('Water the plants');
    await expect.poll(() => stage.locator('#reminders-status').textContent()).toBe('2 of 5 done');
    const sources = await page.evaluate(() =>
      [...document.querySelectorAll('link[rel=stylesheet], script[src]')].map(
        (element) => element.getAttribute('href') ?? element.getAttribute('src'),
      ),
    );
    expect(sources).toContain('examples/reminders/reminders.css');
    expect(sources).toContain('examples/reminders/reminders.js');
    expect(problems).toEqual([]);
  });
});

describe('the overview', () => {
  it('centers the phone of its first scene where there is no room for the window', async () => {
    const { page } = await pages.open('docs/index.html');
    const [scene, phone, shown] = await page.evaluate(() => {
      const edges = (/** @type {string} */ selector) => {
        const box = /** @type {Element} */ (
          document.querySelector(selector)
        ).getBoundingClientRect();
        return { left: box.left, right: box.right };
      };
      const window = /** @type {Element} */ (document.querySelector('.point .window'));
      return [
        edges('.point.platforms .scene'),
        edges('.point .phone'),
        getComputedStyle(window).display !== 'none',
      ];
    });
    expect(shown).toBe(false);
    expect(Math.abs(phone.left - scene.left - (scene.right - phone.right))).toBeLessThan(2);
  });

  it('drifts its rows of standards past one another as the page scrolls', async () => {
    const { page } = await pages.open('docs/index.html', {
      viewport: { width: 1280, height: 800 },
    });
    const rows = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.point.standards .scene p')].map(
          (row) => row.getBoundingClientRect().left,
        ),
      );
    const scrollBy = (/** @type {number} */ offset) =>
      page.evaluate((offset) => {
        const scene = /** @type {Element} */ (document.querySelector('.point.standards .scene'));
        scrollTo({
          top: scene.getBoundingClientRect().top + scrollY + offset,
          behavior: 'instant',
        });
        // A scroll-driven animation takes its new value on the frame after.
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, offset);

    await scrollBy(-600);
    const before = await rows();
    await scrollBy(-100);
    const after = await rows();

    expect(before).toHaveLength(3);
    // Each row moves, and the middle one the other way from its neighbors.
    const moved = after.map((left, row) => Math.sign(left - before[row]));
    expect(moved[0]).not.toBe(0);
    expect(moved[1]).toBe(-moved[0]);
    expect(moved[2]).toBe(moved[0]);
  });

  it('sweeps the dark appearance across its accessibility scene as the page scrolls', async () => {
    const ground = async (/** @type {import('playwright').BrowserContextOptions} */ options) => {
      const { page } = await pages.open('docs/index.html', {
        viewport: { width: 1280, height: 800 },
        ...options,
      });
      const read = () =>
        page.evaluate(() => {
          const scene = /** @type {Element} */ (
            document.querySelector('.point.accessibility .scene')
          );
          return parseFloat(getComputedStyle(scene).backgroundPositionX);
        });
      const scrollBy = (/** @type {number} */ offset) =>
        page.evaluate((offset) => {
          const scene = /** @type {Element} */ (
            document.querySelector('.point.accessibility .scene')
          );
          scrollTo({
            top: scene.getBoundingClientRect().top + scrollY + offset,
            behavior: 'instant',
          });
          return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        }, offset);
      await scrollBy(-600);
      const before = await read();
      await scrollBy(-100);
      return [before, await read()];
    };

    const [before, after] = await ground({});
    expect(after).toBeGreaterThan(before);

    // Under reduced motion the line stays in the middle.
    expect(await ground({ reducedMotion: 'reduce' })).toEqual([50, 50]);
  });

  it('raises the sheet in its first scene as the page scrolls', async () => {
    /** How far down its phone the sheet sits, at the top of the page and further down it. */
    const sheet = async (/** @type {import('playwright').BrowserContextOptions} */ options) => {
      const { page } = await pages.open('docs/index.html', {
        viewport: { width: 1280, height: 800 },
        ...options,
      });
      const read = () =>
        page.evaluate(() => {
          const top = (/** @type {string} */ selector) =>
            /** @type {Element} */ (document.querySelector(selector)).getBoundingClientRect().top;
          return Math.round(top('.point .phone .sample') - top('.point .phone'));
        });
      const waiting = await read();
      await page.evaluate(() => {
        scrollTo({ top: 600, behavior: 'instant' });
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      return [waiting, await read()];
    };

    const [waiting, risen] = await sheet({});
    expect(waiting).toBeGreaterThan(risen);

    // Under reduced motion the sheet is up from the start.
    expect(await sheet({ reducedMotion: 'reduce' })).toEqual([risen, risen]);
  });

  it.each([700, 820, 1000, 1280])(
    'gives its first point the full width and sets the other two beneath, %i wide',
    async (width) => {
      const { page } = await pages.open('docs/index.html', { viewport: { width, height: 800 } });
      const [lead, second, third] = await page.evaluate(() =>
        [...document.querySelectorAll('.point')].map((point) => {
          const { left, right, top } = point.getBoundingClientRect();
          return { left, right, top };
        }),
      );
      expect(lead.left).toBe(second.left);
      expect(lead.right).toBe(third.right);
      expect(second.top).toBe(third.top);
      expect(second.top).toBeGreaterThan(lead.top);
    },
  );

  it('pushes a list in over the lists in its first scene as the page scrolls', async () => {
    /** Where the second page sits across its window, at the top of the page and further down it. */
    const pushed = async (/** @type {import('playwright').BrowserContextOptions} */ options) => {
      const { page } = await pages.open('docs/index.html', {
        viewport: { width: 1280, height: 800 },
        ...options,
      });
      const read = () =>
        page.evaluate(() => {
          const left = (/** @type {string} */ selector) =>
            /** @type {Element} */ (document.querySelector(selector)).getBoundingClientRect().left;
          return Math.round(left('.point .window .page + .page') - left('.point .window'));
        });
      const waiting = await read();
      await page.evaluate(() => {
        scrollTo({ top: 600, behavior: 'instant' });
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      return [waiting, await read()];
    };

    const [waiting, arrived] = await pushed({});
    expect(waiting).toBeGreaterThan(0);
    expect(arrived).toBe(0);

    // Under reduced motion the window stays on its lists.
    expect(await pushed({ reducedMotion: 'reduce' })).toEqual([waiting, waiting]);
  });

  it('holds its rows of standards still where motion is reduced', async () => {
    const { page } = await pages.open('docs/index.html', {
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const first = () =>
      page.evaluate(() => {
        const row = /** @type {Element} */ (document.querySelector('.point.standards .scene p'));
        return row.getBoundingClientRect().left;
      });
    const before = await first();
    await page.evaluate(() => scrollBy({ top: 300, behavior: 'instant' }));
    expect(await first()).toBe(before);
  });

  it('opens each of its points with a scene to look at, not to use', async () => {
    const { page } = await pages.open('docs/index.html');
    const scenes = await page.evaluate(() =>
      [...document.querySelectorAll('.point')].map((point) => {
        const scene = point.querySelector('.scene');
        return {
          inert: scene instanceof HTMLElement && scene.inert,
          height: scene?.getBoundingClientRect().height ?? 0,
          ground: scene ? getComputedStyle(scene).backgroundImage : '',
        };
      }),
    );
    expect(scenes).toHaveLength(3);
    for (const { inert, height, ground } of scenes) {
      expect(inert).toBe(true);
      expect(height).toBeGreaterThan(150);
      expect(ground).toContain('gradient');
    }

    // Nothing in a scene takes the keyboard: the first stops are the page's own.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('.scene'))).toBeNull();
  });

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
  it('has a page in the docs that shows the markup, styles and JavaScript it runs', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replace(/\s+/g, ' ').replace(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/examples/reminders.html').match(
          new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`),
        ) ?? [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    const [, body = ''] =
      read('docs/examples/reminders/today.html').match(
        /(<header class="toolbar">[\s\S]*<\/dialog>)\s*<\/body>/,
      ) ?? [];

    expect(body).not.toBe('');
    expect(shape(shown('reminders-markup'))).toBe(shape(body));
    expect(shown('reminders-styles').trim()).toBe(
      read('docs/examples/reminders/reminders.css').trim(),
    );
    expect(shown('reminders-javascript').trim()).toBe(
      read('docs/examples/reminders/reminders.js').trim(),
    );
  });

  it('opens from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/reminders.html');
    await page.getByRole('link', { name: 'Open Reminders' }).click();
    await page.waitForURL('**/examples/reminders/index.html');
  });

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

  it('adds a reminder named in its sheet, above those that matter less', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    await page.getByRole('button', { name: 'New Reminder' }).click();
    await page.getByRole('textbox', { name: 'Title' }).fill('Water the plants');
    await page.getByRole('radio', { name: 'Medium' }).check();
    await page.getByRole('button', { name: 'Add' }).click();
    await expect
      .poll(() => page.locator('#reminders li').nth(1).textContent())
      .toContain('Water the plants');
    await expect.poll(() => page.locator('#reminders-status').textContent()).toBe('2 of 5 done');
    // The sheet leaves with its own motion before it closes.
    await expect.poll(() => page.locator('dialog[open]').count()).toBe(0);
  });

  it('hides the completed reminders, and clears them', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const showing = () => page.locator('#reminders li:not([hidden])').count();
    await page.getByRole('switch', { name: 'Hide completed' }).check();
    await expect.poll(showing).toBe(2);
    await page.getByRole('switch', { name: 'Hide completed' }).uncheck();
    await expect.poll(showing).toBe(4);
    await page.getByRole('button', { name: 'Clear Completed' }).click();
    await expect.poll(() => page.locator('#reminders li').count()).toBe(2);
    await expect.poll(() => page.locator('#reminders-status').textContent()).toBe('0 of 2 done');
  });

  it('says so when a list has nothing left to show', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const left = page.locator('#reminders input:not(:checked)');
    while (await left.count()) await left.first().check();
    await page.getByRole('switch', { name: 'Hide completed' }).check();
    await expect.poll(() => page.locator('#reminders-empty').isVisible()).toBe(true);
    expect(await page.locator('#reminders-none-found').isVisible()).toBe(false);
    expect(await page.locator('#reminders-empty h2').textContent()).toBe('Nothing to Do');
  });

  it('searches its reminders as a person types', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const showing = () => page.locator('#reminders li:not([hidden])').allTextContents();
    await page.getByRole('searchbox', { name: 'Search' }).fill('pricing');
    await expect.poll(async () => (await showing()).length).toBe(1);
    expect((await showing())[0]).toContain('Review the pricing page');
    await page.getByRole('searchbox', { name: 'Search' }).fill('nothing like this');
    await expect.poll(() => page.locator('#reminders-none-found').isVisible()).toBe(true);
    expect(await page.locator('#reminders-empty').isVisible()).toBe(false);
    await page.getByRole('searchbox', { name: 'Search' }).fill('');
    await expect.poll(async () => (await showing()).length).toBe(4);
  });

  it('leads back to the examples from its first page', async () => {
    const { page } = await pages.open(home);
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/docs/examples/index.html');
  });
});

describe('the Settings example', () => {
  const app = 'docs/examples/settings/index.html';

  it('has a page in the docs that shows the markup and JavaScript it runs', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replace(/\s+/g, ' ').replace(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/examples/settings.html').match(
          new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`),
        ) ?? [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    const [, body = ''] =
      read(app).match(/(<header class="toolbar">[\s\S]*<\/main>)\s*<\/body>/) ?? [];

    expect(body).not.toBe('');
    expect(shape(shown('settings-markup'))).toBe(shape(body));
    expect(shown('settings-javascript').trim()).toBe(
      read('docs/examples/settings/settings.js').trim(),
    );
  });

  it('opens from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/settings.html');
    await page.getByRole('link', { name: 'Open Settings' }).click();
    await page.waitForURL('**/examples/settings/index.html');
  });

  it('leads back to the examples', async () => {
    const { page } = await pages.open(app);
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/docs/examples/index.html');
  });

  it('applies the appearance and the accent as they are chosen', async () => {
    const { page, problems } = await pages.open(app);
    const ground = () => style(page, 'body', 'background-color');
    const light = await ground();
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect.poll(ground).not.toBe(light);
    await page.getByRole('radio', { name: 'Light' }).check();
    await expect.poll(ground).toBe(light);

    const accent = () => style(page, 'body', '--accent');
    const blue = await accent();
    await page.getByRole('combobox', { name: 'Accent' }).selectOption('Green');
    await expect.poll(accent).not.toBe(blue);
    await page.getByRole('combobox', { name: 'Accent' }).selectOption('Blue');
    await expect.poll(accent).toBe(blue);
    expect(problems).toEqual([]);
  });

  it('sets the size of the text as its slider moves', async () => {
    const { page } = await pages.open(app);
    const size = () => style(page, 'h1', 'font-size');
    const before = parseFloat(await size());
    await page.getByRole('slider', { name: 'Text size' }).fill('22');
    await expect.poll(async () => parseFloat(await size())).toBeGreaterThan(before);
  });

  it('keeps its advanced settings behind a disclosure control', async () => {
    const { page } = await pages.open(app);
    const kept = page.getByRole('combobox', { name: 'Keep completed reminders' });
    expect(await kept.isVisible()).toBe(false);
    await page.getByText('Advanced', { exact: true }).click();
    await expect.poll(() => kept.isVisible()).toBe(true);
  });

  it('turns off what depends on a switch that is off', async () => {
    const { page } = await pages.open(app);
    await page.getByRole('switch', { name: 'Allow notifications' }).uncheck();
    await expect.poll(() => page.locator('[name="summary"]').isDisabled()).toBe(true);
    await expect.poll(() => page.locator('[name="sound"]').isDisabled()).toBe(true);
  });
});

describe('the Storage example', () => {
  const app = 'docs/examples/storage/index.html';

  it('has a page in the docs that shows the markup it is made of', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replace(/\s+/g, ' ').replace(/\s*([<>])\s*/g, '$1');
    const [, shown = ''] =
      read('docs/examples/storage.html').match(
        /<code id="storage-markup"[^>]*>([\s\S]*?)<\/code>/,
      ) ?? [];
    const [, body = ''] =
      read(app).match(/(<header class="toolbar">[\s\S]*<\/main>)\s*<\/body>/) ?? [];

    expect(body).not.toBe('');
    expect(
      shape(shown.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')),
    ).toBe(shape(body));
  });

  it('opens from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/storage.html');
    await page.getByRole('link', { name: 'Open Storage' }).click();
    await page.waitForURL('**/examples/storage/index.html');
  });

  it('leads back to the examples', async () => {
    const { page } = await pages.open(app);
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/docs/examples/index.html');
  });

  it('reports with the status components, each in its place', async () => {
    const { page, problems } = await pages.open(app);
    await page.waitForFunction(() => customElements.get('copy-button'));
    for (const part of [
      '.notice',
      'meter',
      '.box',
      'table',
      'progress[value]',
      'progress:not([value])',
      '.badge',
    ]) {
      expect(await page.locator(part).first().isVisible(), part).toBe(true);
    }
    expect(await page.locator('.empty copy-button button').isVisible()).toBe(true);
    expect(problems).toEqual([]);
  });
});
