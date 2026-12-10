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
    expect(await caution.getAttribute('class')).toBe('caution');
    for (const level of ['none', 'normal', 'routine', 'caution', 'warning', 'critical']) {
      expect(await grid.locator(`tbody td.${level}`).count()).toBeGreaterThan(0);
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

  it('takes the data a page gave it before it was defined', async () => {
    const { page } = await open();
    const drawn = await page.evaluate(() => {
      const element = /** @type {any} */ (document.createElement('late-interval-grid'));
      element.columns = [{ label: 'Monday', tick: 'M' }];
      element.rows = [
        {
          label: 'iPad',
          tick: 'iPad',
          cells: [{ from: 0, to: 1, level: 'normal', label: 'iPad, Monday' }],
        },
      ];
      document.body.append(element);
      const defined = /** @type {any} */ (customElements.get('interval-grid'));
      defined.define.call(class extends defined {}, 'late-interval-grid');
      return element.querySelectorAll('tbody td').length === 1;
    });
    expect(drawn).toBe(true);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'interval-grid')).toEqual([]);
  });
});
