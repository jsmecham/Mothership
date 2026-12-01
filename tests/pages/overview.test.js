import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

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
        return new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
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
          return Number.parseFloat(getComputedStyle(scene).backgroundPositionX);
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
          return new Promise((done) => {
            requestAnimationFrame(() => requestAnimationFrame(done));
          });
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
        return new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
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
        return new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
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
