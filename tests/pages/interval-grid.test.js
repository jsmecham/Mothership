import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, forced, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * Open the fixture once its grids are drawn.
 *
 * @param {import('playwright').BrowserContextOptions} [options]
 */
async function open(options = phone) {
  const opened = await pages.open('interval-grid', options);
  await opened.page.waitForFunction(
    () => document.querySelectorAll('#calendar tbody td').length === 24 * 7,
  );
  return opened;
}

/**
 * The accessible name of the element that has the focus.
 *
 * @param {import('playwright').Page} page
 */
const focused = (page) =>
  page.evaluate(
    () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.id,
  );

/**
 * How far a grid is scrolled from its end.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
const fromEnd = (page, id) =>
  page
    .locator(`#${id}`)
    .evaluate((grid) => grid.scrollWidth - grid.clientWidth - Math.abs(grid.scrollLeft));

describe('an interval grid', () => {
  it('is a grid named by its label, its rows labelled and each cell named and drawn by its level', async () => {
    const { page, problems } = await open();
    const grid = page.getByRole('grid', { name: 'Each feed over two days, an hour a cell' });
    expect(await grid.getByRole('rowheader').allTextContents()).toEqual([
      'coinbase',
      'binance-us',
      'Check',
    ]);
    expect(await grid.locator('tbody tr').first().locator('td').count()).toBe(48);
    const caution = grid.getByRole('gridcell', { name: 'Hour 18, coinbase: caution' });
    expect(await caution.getAttribute('data-level')).toBe('caution');
    expect(await caution.getAttribute('class')).toBe('caution');
    for (const level of ['none', 'normal', 'routine', 'caution', 'warning', 'critical']) {
      expect(await grid.locator(`tbody td[data-level="${level}"]`).count()).toBeGreaterThan(0);
    }
    expect(problems).toEqual([]);
  });

  it('labels its columns sparsely, each read whole, the drawn labels taking no width', async () => {
    const { page } = await open();
    const heads = page.locator('#timeline thead th');
    expect(await heads.count()).toBe(48);
    expect(await heads.first().locator('.tick').textContent()).toBe('1');
    expect(await heads.first().locator('.tick').getAttribute('aria-hidden')).toBe('true');
    expect(await heads.first().locator('.visually-hidden').textContent()).toBe('Hour 1');
    expect(await heads.nth(1).locator('.tick').textContent()).toBe('');
    // Each column is a cell wide, whatever its label.
    const cell = await box(page, '#timeline tbody td');
    expect((await box(page, '#timeline thead th:nth-child(2)')).width).toBe(cell.width);
  });

  it('makes each cell at least the 24-point target and draws each level in its color', async () => {
    const { page } = await open();
    const drawn = await page.evaluate(() => {
      const cells = [...document.querySelectorAll('#timeline tbody td')];
      const small = cells.filter((cell) => {
        const { width, height } = cell.getBoundingClientRect();
        return width < 24 || height < 24;
      }).length;
      const probe = document.createElement('i');
      document.body.append(probe);
      /** @param {string} token */
      const colorOf = (token) => {
        probe.style.backgroundColor = `var(${token})`;
        return getComputedStyle(probe).backgroundColor;
      };
      const expected = {
        normal: colorOf('--gray-5'),
        routine: colorOf('--gray-3'),
        caution: colorOf('--yellow'),
        warning: colorOf('--orange'),
        critical: colorOf('--red'),
      };
      probe.remove();
      const levels = Object.fromEntries(
        Object.keys(expected).map((level) => {
          const cell = /** @type {Element} */ (document.querySelector(`#timeline td.${level}`));
          return [level, getComputedStyle(cell).backgroundColor];
        }),
      );
      return { small, levels, expected };
    });
    expect(drawn.small).toBe(0);
    expect(drawn.levels).toEqual(drawn.expected);
  });

  it('opens at its end, where the newest interval is, and stays there as it grows', async () => {
    const { page } = await open();
    await expect.poll(() => fromEnd(page, 'timeline')).toBeLessThanOrEqual(1);
    expect(await fromEnd(page, 'timeline')).toBeGreaterThan(-1);
    await page.evaluate(() => {
      const grid = /** @type {any} */ (document.getElementById('timeline'));
      grid.rows = grid.rows.map((/** @type {any} */ row) => ({
        ...row,
        cells: [...row.cells, { ...row.cells[0], label: `${row.label}: the newest` }],
      }));
    });
    expect(await page.locator('#timeline tbody tr').first().locator('td').count()).toBe(49);
    expect(await fromEnd(page, 'timeline')).toBeLessThanOrEqual(1);
  });

  it('holds its row labels in view as it scrolls sideways', async () => {
    const { page } = await open();
    const grid = await box(page, '#timeline');
    await page.locator('#timeline').evaluate((element) => {
      element.scrollLeft = 200;
    });
    const label = await box(page, '#timeline tbody th');
    expect(Math.abs(label.left - grid.left)).toBeLessThan(1);
  });

  it('is one tab stop, on its newest cell, which the arrows, Home and End move', async () => {
    const { page } = await open(desktop);
    await page.locator('h1').click();
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('Hour 48, coinbase: normal');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('Hour 48, Check: normal');
    // Past the last row the focus stays put.
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('Hour 48, Check: normal');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    expect(await focused(page)).toBe('Hour 46, Check: normal');
    await page.keyboard.press('Home');
    expect(await focused(page)).toBe('Hour 1, Check: normal');
    await page.keyboard.press('Control+End');
    expect(await focused(page)).toBe('Hour 48, Check: normal');
    await page.keyboard.press('Control+Home');
    expect(await focused(page)).toBe('Hour 1, coinbase: normal');
    // The cell the focus left is the grid's one stop: Tab leaves, Shift+Tab returns.
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('after');
    await page.keyboard.press('Shift+Tab');
    expect(await focused(page)).toBe('Hour 1, coinbase: normal');
    expect(await page.locator('#timeline td[tabindex="0"]').count()).toBe(1);
  });

  it('scrolls a cell the focus moves to into view, clear of the row labels', async () => {
    const { page } = await open(phone);
    await page.locator('#timeline td[tabindex="0"]').focus();
    await page.keyboard.press('Home');
    const label = await box(page, '#timeline tbody tr:first-child th');
    const cell = await box(page, '#timeline tbody tr:first-child td');
    expect(cell.left).toBeGreaterThanOrEqual(label.right - 1);
  });

  it('chooses a cell by Enter, Space or a press, shows it chosen and says so in `choose`', async () => {
    const { page } = await open(desktop);
    await page.evaluate(() => {
      /** @type {any[]} */
      const chosen = [];
      Object.assign(window, { chosen });
      document.addEventListener('choose', (event) => {
        const { row, column, cell } = /** @type {CustomEvent} */ (event).detail;
        chosen.push([row, column, cell.label]);
      });
    });
    const chosen = () => page.evaluate(() => /** @type {any} */ (window).chosen);
    await page.locator('#timeline td[tabindex="0"]').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    expect(await chosen()).toEqual([[0, 46, 'Hour 47, coinbase: normal']]);
    expect(
      await page
        .locator('#timeline')
        .getByRole('gridcell', { name: 'Hour 47, coinbase: normal' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press(' ');
    await page
      .locator('#timeline')
      .getByRole('gridcell', { name: 'Hour 18, binance-us: caution' })
      .click();
    expect((await chosen()).slice(1)).toEqual([
      [1, 46, 'Hour 47, binance-us: normal'],
      [1, 17, 'Hour 18, binance-us: caution'],
    ]);
    expect(await page.locator('#timeline td[aria-selected="true"]').count()).toBe(1);
    expect(await focused(page)).toBe('Hour 18, binance-us: caution');
  });

  it('keeps its tab stop on the chosen cell, and on the cell a person is on, as its rows change', async () => {
    const { page } = await open(desktop);
    const redraw = () =>
      page.evaluate(() => {
        const grid = /** @type {any} */ (document.getElementById('calendar'));
        grid.rows = [...grid.rows];
      });
    await page.evaluate(() => {
      const grid = /** @type {any} */ (document.getElementById('calendar'));
      grid.chosen = { row: 5, column: 2 };
    });
    expect(await page.locator('#calendar td[tabindex="0"]').getAttribute('aria-label')).toBe(
      'Hour 54, coinbase: normal',
    );
    await page.locator('#calendar td[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await redraw();
    expect(await focused(page)).toBe('Hour 78, coinbase: normal');
    expect(await page.locator('#calendar td[tabindex="0"]').getAttribute('aria-label')).toBe(
      'Hour 78, coinbase: normal',
    );
  });

  it('runs from the right where its text does, opening at its end there', async () => {
    const { page } = await open(desktop);
    await page.evaluate(() => {
      document.documentElement.dir = 'rtl';
      const grid = /** @type {any} */ (document.getElementById('timeline'));
      const fresh = document.createElement('interval-grid');
      fresh.id = 'fresh';
      Object.assign(fresh, { columns: grid.columns, rows: grid.rows });
      grid.after(fresh);
    });
    await expect.poll(() => fromEnd(page, 'fresh')).toBeLessThanOrEqual(1);
    expect(await page.locator('#fresh').evaluate((grid) => grid.scrollLeft)).toBeLessThan(0);
    await page.locator('#fresh td[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    expect(await focused(page)).toBe('Hour 47, coinbase: normal');
    await page.keyboard.press('ArrowLeft');
    expect(await focused(page)).toBe('Hour 48, coinbase: normal');
  });

  it('sets a calendar’s row labels at the end, beside its cells', async () => {
    const { page } = await open();
    expect(await style(page, '#calendar tbody th', 'text-align')).toBe('end');
    expect(await style(page, '#timeline tbody th', 'text-align')).not.toBe('end');
  });

  it('gives each level a look of its own under forced colors', async () => {
    const { page } = await open(forced);
    const looks = await page.evaluate(() =>
      ['none', 'normal', 'routine', 'caution', 'warning', 'critical'].map((level) => {
        const cell = /** @type {Element} */ (document.querySelector(`#timeline td.${level}`));
        const drawn = getComputedStyle(cell);
        return `${drawn.backgroundColor} ${drawn.boxShadow}`;
      }),
    );
    expect(new Set(looks).size).toBe(6);
  });

  /**
   * The colors a list of tokens and system colors resolve to, in their order.
   *
   * @param {import('playwright').Page} page
   * @param {string[]} colors
   */
  const resolved = (page, colors) =>
    page.evaluate((colors) => {
      const probe = document.createElement('i');
      probe.style.forcedColorAdjust = 'none';
      document.body.append(probe);
      const found = colors.map((color) => {
        probe.style.backgroundColor = color;
        return getComputedStyle(probe).backgroundColor;
      });
      probe.remove();
      return found;
    }, colors);

  /**
   * The fill and the edge of the first cell of each of the trades' levels, and
   * of each swatch of their legend.
   *
   * @param {import('playwright').Page} page
   */
  const trades = (page) =>
    page.evaluate(() => {
      /** @param {Element | null} element */
      const look = (element) => {
        const drawn = getComputedStyle(/** @type {Element} */ (element));
        return { fill: drawn.backgroundColor, edge: drawn.boxShadow };
      };
      return {
        cells: Object.fromEntries(
          ['win', 'loss', 'refusal', 'none'].map((level) => [
            level,
            look(document.querySelector(`#trades td[data-level="${level}"]`)),
          ]),
        ),
        swatches: [...document.querySelectorAll('#trades .interval-grid-swatch')].map(look),
      };
    });

  it('draws a page’s own levels in the colors the page gives them, and one given none as an outline', async () => {
    const { page, problems } = await open();
    const [green, red, orange, outline] = await resolved(page, [
      'var(--green)',
      'var(--red)',
      'var(--orange)',
      'var(--separator-opaque)',
    ]);
    const { cells } = await trades(page);
    expect(cells.win.fill).toBe(green);
    expect(cells.loss.fill).toBe(red);
    expect(cells.refusal.fill).toBe(orange);
    expect(cells.none.fill).toBe('rgba(0, 0, 0, 0)');
    expect(cells.none.edge).toContain(outline);
    const grid = page.getByRole('grid', {
      name: 'Each market’s trades over a day, an hour a cell',
    });
    const win = grid.getByRole('gridcell', { name: 'BTC, 0:00: win' });
    expect(await win.getAttribute('data-level')).toBe('win');
    // Only a level of the default legend is a class as well.
    expect(await win.getAttribute('class')).toBeNull();
    expect(problems).toEqual([]);
  });

  it('fills the page’s list with its legend, a swatch drawn as the level’s cells are beside its words', async () => {
    const { page } = await open();
    const items = page.locator('#trades .interval-grid-legend > li');
    expect(await items.allTextContents()).toEqual(['Win', 'Loss', 'Refused']);
    expect(await items.first().locator('.interval-grid-swatch').getAttribute('aria-hidden')).toBe(
      'true',
    );
    const { cells, swatches } = await trades(page);
    expect(swatches.map((swatch) => swatch.fill)).toEqual([
      cells.win.fill,
      cells.loss.fill,
      cells.refusal.fill,
    ]);
    // The list follows the cells, and stays in view as they scroll.
    const table = await box(page, '#trades > table');
    const before = await box(page, '#trades .interval-grid-legend');
    expect(before.top).toBeGreaterThanOrEqual(table.bottom);
    await page.locator('#trades').evaluate((grid) => {
      grid.scrollLeft = 0;
    });
    const after = await box(page, '#trades .interval-grid-legend');
    expect(Math.abs(after.left - before.left)).toBeLessThan(1);
    expect(after.width).toBe(before.width);
    // A legend that changes is drawn again, and none leaves the list empty.
    await page.evaluate(() => {
      const grid = /** @type {any} */ (document.getElementById('trades'));
      grid.legend = [{ level: 'loss', label: 'Lost' }];
    });
    expect(await items.allTextContents()).toEqual(['Lost']);
    expect(await items.locator('.interval-grid-swatch').getAttribute('data-level')).toBe('loss');
    await page.evaluate(() => {
      const grid = /** @type {any} */ (document.getElementById('trades'));
      grid.legend = null;
    });
    expect(await items.count()).toBe(0);
  });

  it('writes a level’s changed words into the text that holds them', async () => {
    const { page } = await open();
    const written = await page.evaluate(() => {
      const grid = /** @type {any} */ (document.getElementById('trades'));
      const words = grid.querySelector('.interval-grid-legend > li > :last-child');
      const node = words.firstChild;
      const observer = new MutationObserver(() => {});
      observer.observe(words, { childList: true });
      grid.legend = grid.legend.map((/** @type {{ level: string }} */ entry) =>
        entry.level === 'win' ? { ...entry, label: 'Won' } : entry,
      );
      return {
        lists: observer.takeRecords().length,
        same: words.firstChild === node,
        text: words.textContent,
      };
    });
    expect(written).toEqual({ lists: 0, same: true, text: 'Won' });
  });

  it('takes a color for a level from a part of the page, a default level’s among them', async () => {
    const { page } = await open();
    await page.evaluate(() => {
      document.body.style.setProperty('--interval-grid-level-normal', 'rgb(1, 2, 3)');
      document.body.style.setProperty('--interval-grid-level-none', 'rgb(4, 5, 6)');
      document.body.style.setProperty('--interval-grid-level-win', 'rgb(7, 8, 9)');
    });
    expect(await style(page, '#timeline td[data-level="normal"]', 'background-color')).toBe(
      'rgb(1, 2, 3)',
    );
    expect(await style(page, '#timeline td[data-level="none"]', 'background-color')).toBe(
      'rgb(4, 5, 6)',
    );
    // The grid's own color for a level is nearer than the page's.
    expect(await style(page, '#trades td[data-level="win"]', 'background-color')).not.toBe(
      'rgb(7, 8, 9)',
    );
  });

  it('tells a page’s levels apart under forced colors by their place in the legend, or by the system color given', async () => {
    const { page } = await open(forced);
    const [canvas, gray, mark, highlight, green] = await resolved(page, [
      'Canvas',
      'GrayText',
      'Mark',
      'Highlight',
      'var(--green)',
    ]);
    const drawn = await trades(page);
    // No level keeps the page's color: each takes the look of its place.
    expect(drawn.cells.win.fill).not.toBe(green);
    expect([drawn.cells.win.fill, drawn.cells.loss.fill, drawn.cells.refusal.fill]).toEqual([
      canvas,
      gray,
      mark,
    ]);
    const looks = Object.values(drawn.cells).map((cell) => `${cell.fill} ${cell.edge}`);
    expect(new Set(looks).size).toBe(4);
    expect(drawn.swatches.map((swatch) => swatch.fill)).toEqual([canvas, gray, mark]);
    await page.evaluate(() => {
      const grid = /** @type {HTMLElement} */ (document.getElementById('trades'));
      grid.style.setProperty('--interval-grid-forced-win', 'Highlight');
    });
    const given = await trades(page);
    expect(given.cells.win.fill).toBe(highlight);
    expect(given.swatches[0].fill).toBe(highlight);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'interval-grid')).toEqual([]);
  });
});
