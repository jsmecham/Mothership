import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, overflowing, phone, startPages, violations } from '#support/pages.js';

/** @import { BrowserContextOptions, Locator, Page } from 'playwright' */
/** @import { CategoryChart } from '../../charts/category-chart.js' */
/** @import { DistributionChart } from '../../charts/distribution-chart.js' */
/** @import { CrosshairPosition, LineChart, ViewMove } from '../../charts/line-chart.js' */
/** @import { SparkLine } from '../../charts/spark-line.js' */

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

const START = Date.parse('2026-05-01T12:00:00Z');

/** A desktop window that reads dates in English, as the readings below are written. */
const options = { ...desktop, locale: 'en-US' };

/**
 * Open the fixture, once its elements are defined, in a window `width` wide
 * where one is given.
 *
 * @param {number} [width]
 */
async function open(width) {
  const opened = await pages.open(
    'charts',
    width === undefined ? options : { ...options, viewport: { width, height: 700 } },
  );
  await opened.page.waitForFunction(() =>
    ['line-chart', 'category-chart', 'distribution-chart', 'spark-line'].every((name) =>
      customElements.get(name),
    ),
  );
  return opened;
}

/** Two animation frames, so the frame a change is drawn in has passed. */
const settle = (/** @type {Page} */ page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      }),
  );

/**
 * A computed style of the first element a locator finds.
 *
 * @param {Locator} locator
 * @param {string} property
 */
const css = (locator, property) =>
  locator
    .first()
    .evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

/**
 * The boxes of a chart, as one string to compare before and after a change:
 * the element's, its picture's and the plot's clip, and with `next` the box of
 * the element that follows it. Waits two animation frames first, so the frame
 * a change is drawn in has passed.
 *
 * @param {Locator} chart
 * @param {{ next?: boolean }} [given]
 */
function measureBoxes(chart, given = {}) {
  return chart.evaluate(async (element, { next }) => {
    await new Promise((done) => {
      requestAnimationFrame(() => requestAnimationFrame(done));
    });
    /** @param {Element | null} target */
    const box = (target) => {
      const rect = target?.getBoundingClientRect();
      return rect ? [rect.x, rect.y, rect.width, rect.height] : [];
    };
    const clip = element.querySelector('clipPath rect');
    return JSON.stringify({
      element: box(element),
      picture: box(element.querySelector('svg')),
      ...(next ? { next: box(element.nextElementSibling) } : {}),
      plot: ['x', 'y', 'width', 'height'].map((name) => clip?.getAttribute(name)),
    });
  }, given);
}

/**
 * The fixture, with its chart given its data: an index every thirty seconds of
 * a five-minute span and two asks that step, a threshold, a band, a shaded last
 * minute and the present moment.
 *
 * @param {number} [width]
 */
async function draw(width) {
  const opened = await open(width);
  await opened.page.evaluate((start) => {
    const chart = /** @type {LineChart} */ (document.querySelector('#chart'));
    const index = [100, 101, 103, 102, 104, 107, 106, 108, 109, 111];
    chart.domainX = [start, start + 300_000];
    chart.formatY = (value) => value.toFixed(1);
    chart.series = [
      {
        id: 'index',
        label: 'Index',
        area: true,
        points: index.map((y, i) => ({ x: start + i * 30_000, y })),
      },
      {
        id: 'ask-up',
        label: 'Ask up',
        shape: 'step',
        points: [
          { x: start, y: 102 },
          { x: start + 120_000, y: 105 },
        ],
      },
      {
        id: 'ask-down',
        label: 'Ask down',
        shape: 'step',
        points: [
          { x: start, y: 99 },
          { x: start + 150_000, y: 97 },
        ],
      },
    ];
    chart.references = [
      { id: 'threshold', label: 'Threshold', y: 105 },
      { id: 'band', label: 'Band', from: 98, to: 100 },
    ];
    chart.ranges = [
      { id: 'last-minute', label: 'Last minute', from: start + 240_000, to: start + 300_000 },
    ];
    chart.now = start + 270_000;
  }, START);
  await expect
    .poll(() =>
      opened.page
        .locator('#chart .chart-series [data-series="index"] .chart-line')
        .getAttribute('d'),
    )
    .toMatch(/^M/);
  return opened;
}

/**
 * A second line chart on the page, of a value between 0 and 1 against seconds
 * left, which run backwards from 300 to 0: two series, three marks, a
 * rectangle, the present moment by name.
 *
 * @param {Record<string, string>} [attributes]
 * @param {number} [width]
 */
async function countdown(attributes = {}, width) {
  const opened = await draw(width);
  await opened.page.evaluate((extra) => {
    const element = /** @type {LineChart} */ (document.createElement('line-chart'));
    element.id = 'countdown';
    const given = { label: 'Countdown', 'end-labels': '', 'now-label': 'Now', ...extra };
    for (const [name, value] of Object.entries(given)) {
      element.setAttribute(name, value);
    }
    document.querySelector('#chart')?.after(element);
    element.domainX = [300, 0];
    element.domainY = [0, 1];
    element.formatY = (value) => value.toFixed(2);
    element.series = [
      {
        id: 'up',
        label: 'Up',
        shape: 'step',
        // Seconds left fall as time passes: the points descend.
        points: [300, 240, 180, 120, 90].map((x, i) => ({ x, y: 0.5 + i * 0.1 })),
      },
      {
        id: 'down',
        label: 'Down',
        shape: 'step',
        points: [300, 240, 180, 120, 90].map((x, i) => ({ x, y: 0.5 - i * 0.1 })),
      },
    ];
    element.ranges = [{ id: 'zone', label: 'May act', from: 120, to: 30, low: 0.8, high: 0.97 }];
    element.references = [{ id: 'even', label: 'Even', y: 0.5 }];
    element.marks = [
      { id: 'seen', label: 'Seen', x: 240, y: 0.6, shape: 'circle' },
      { id: 'sent', label: 'Sent', x: 120, y: 0.8, shape: 'diamond' },
      { id: 'filled', label: 'Filled', x: 100, y: 0.82, shape: 'square' },
      { id: 'late', label: 'Late', x: 400, y: 0.5 },
    ];
    element.axisMarks = [
      { id: 'gap', label: 'Gap', x: 200 },
      { id: 'before', label: 'Before', x: 999 },
    ];
    element.now = 90;
  }, attributes);
  await expect
    .poll(() =>
      opened.page
        .locator('#countdown .chart-series [data-series="up"] .chart-line')
        .getAttribute('d'),
    )
    .toMatch(/^M/);
  return opened;
}

/** An hour, the five minutes of it in view, and the minute still to come, in milliseconds. */
const HOUR = 3_600_000;
const VIEW = 300_000;
const AHEAD = 60_000;

/**
 * The fixture, with its chart given an hour of an index, a point a second, and
 * a view of its last four minutes and the minute still to come, which a person
 * may move through the hour. Each move the page hears of is counted on the
 * chart as `data-moves`, and the last is kept as `data-move`.
 *
 * @param {BrowserContextOptions} [given]
 */
async function hour(given = options) {
  const opened = await pages.open('charts', given);
  await opened.page.waitForFunction(() => customElements.get('line-chart'));
  await opened.page.evaluate(
    ({ start, hour, view, ahead }) => {
      const chart = /** @type {LineChart} */ (document.querySelector('#chart'));
      chart.addEventListener('view', (event) => {
        const detail = /** @type {CustomEvent<ViewMove>} */ (event).detail;
        chart.dataset.moves = String(Number(chart.dataset.moves ?? 0) + 1);
        chart.dataset.move = JSON.stringify(detail);
      });
      chart.setAttribute('now-shape', 'tint');
      chart.formatY = (value) => value.toFixed(1);
      chart.domainY = [90, 120];
      chart.series = [
        {
          id: 'index',
          label: 'Index',
          area: true,
          points: Array.from({ length: hour / 1000 + 1 }, (_, i) => ({
            x: start + i * 1000,
            y: 105 + 10 * Math.sin(i / 40),
          })),
        },
      ];
      chart.extentX = [start, start + hour + ahead];
      chart.domainX = [start + hour + ahead - view, start + hour + ahead];
      chart.now = start + hour;
    },
    { start: START, hour: HOUR, view: VIEW, ahead: AHEAD },
  );
  await expect
    .poll(() =>
      opened.page
        .locator('#chart .chart-series [data-series="index"] .chart-line')
        .getAttribute('d'),
    )
    .toMatch(/^M/);
  return opened;
}

/**
 * A moving chart as it stands: its view, counted in milliseconds from the
 * hour's start, how many moves the page heard of and the last of them, where
 * its scroller is and how far it reaches, and the width of its plot.
 *
 * @param {Locator} chart
 */
function standing(chart) {
  return chart.evaluate(async (element, start) => {
    await new Promise((done) => {
      requestAnimationFrame(() => requestAnimationFrame(done));
    });
    const host = /** @type {LineChart} */ (element);
    const scroller = host.querySelector('.chart-scroller');
    const move = /** @type {ViewMove | null} */ (JSON.parse(host.dataset.move ?? 'null'));
    return {
      view: (host.domainX ?? [0, 0]).map((value) => value - start),
      moves: Number(host.dataset.moves ?? 0),
      move: move && { ...move, domainX: move.domainX.map((value) => value - start) },
      left: scroller?.scrollLeft ?? 0,
      length: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
      plot: Number(host.querySelector('clipPath rect')?.getAttribute('width')),
    };
  }, START);
}

/**
 * Drags one finger from a point by a distance, through the browser's own
 * input pipeline, and holds it there. `on` drags it further at once, to so
 * many times the distance, and `release` lifts it, after a pause, so nothing
 * carries on once it has.
 *
 * @param {Page} page
 * @param {{ x: number, y: number }} from
 * @param {{ x: number, y: number }} by
 */
async function swipe(page, from, by) {
  const client = await page.context().newCDPSession(page);
  /**
   * @param {'touchStart' | 'touchMove' | 'touchEnd'} type
   * @param {number} [along]
   */
  const touch = (type, along) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        along === undefined ? [] : [{ x: from.x + by.x * along, y: from.y + by.y * along }],
    });
  await touch('touchStart', 0);
  for (let step = 1; step <= 12; step++) {
    await touch('touchMove', step / 12);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  return {
    /** @param {number} along */
    on: (along) => touch('touchMove', along),
    release: () => touch('touchEnd'),
  };
}

/**
 * The middle of a moving chart's plot, in the page.
 *
 * @param {Locator} chart
 */
async function middle(chart) {
  const box = await chart.locator('.chart-grid line').first().boundingBox();
  const picture = await chart.locator('svg.chart').boundingBox();
  if (!box || !picture) {
    throw new Error('the chart is not drawn');
  }
  return { x: box.x + box.width / 2, y: picture.y + picture.height / 2 };
}

/**
 * The boxes, in the page, of the picture, the plot and every label shown on
 * the plot.
 *
 * @param {Page} page
 * @param {string} id
 */
function boxes(page, id) {
  return page.locator(id).evaluate(async (element) => {
    await new Promise((done) => {
      requestAnimationFrame(() => requestAnimationFrame(done));
    });
    const picture = element.querySelector('svg');
    const clip = element.querySelector('clipPath rect');
    if (!picture || !clip) {
      throw new Error('the chart is not drawn');
    }
    /** @param {Element} target */
    const box = (target) => {
      const rect = target.getBoundingClientRect();
      return {
        text: target.textContent,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      };
    };
    const outer = box(picture);
    const number = (/** @type {string} */ name) => Number(clip.getAttribute(name));
    const shown = (/** @type {string} */ selector) =>
      [...element.querySelectorAll(selector)]
        .filter((label) => !label.closest('[hidden]') && label.textContent !== '')
        .map(box);
    return {
      picture: outer,
      plot: {
        left: outer.left + number('x'),
        right: outer.left + number('x') + number('width'),
        top: outer.top + number('y'),
        bottom: outer.top + number('y') + number('height'),
      },
      ends: shown('.chart-end-label:not(.chart-measure)'),
      onPlot: shown(
        '.chart-reference text, .chart-range text, .chart-mark text, .chart-axis-mark text, .chart-now-label',
      ),
      ticks: shown('.chart-axis-x text'),
    };
  });
}

/**
 * A chart of categories on the page: an estimate with its interval for each
 * of four buckets, in one series or in two side by side, with a reference
 * line; with `before`, the chart and nothing in it.
 *
 * @param {{ shape?: 'point', two?: boolean, before?: boolean }} [given]
 */
async function buckets(given = {}) {
  const opened = await draw();
  await opened.page.evaluate((given) => {
    const element = /** @type {CategoryChart} */ (document.createElement('category-chart'));
    element.id = 'buckets';
    element.setAttribute('label', 'Edge by price');
    element.setAttribute('description', 'The edge in each price bucket, with its interval.');
    element.setAttribute('x-label', 'Price');
    element.setAttribute('reserve-y', '-00.0');
    if (given.shape) {
      element.setAttribute('shape', given.shape);
    }
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Table of buckets';
    const link = document.createElement('a');
    link.download = 'buckets.csv';
    link.textContent = 'Download the buckets';
    details.append(summary, link, document.createElement('table'));
    const legend = document.createElement('ul');
    legend.className = 'chart-legend';
    element.append(details, legend);
    document.querySelector('#chart')?.after(element);
    if (given.before) {
      return;
    }
    element.formatY = (value) => value.toFixed(1);
    element.categories = ['80–85', '85–90', '90–95', '95–97'];
    element.series = [
      {
        id: 'evidence',
        label: 'Evidence',
        values: [
          { value: 2, low: 0.5, high: 3.5 },
          { value: -1, low: -2.5, high: 0.5 },
          { value: 4, low: 3, high: 5 },
          null,
        ],
      },
      ...(given.two
        ? [
            {
              id: 'backtest',
              label: 'Backtest',
              values: [{ value: 1 }, { value: 1.5 }, { value: 3 }, { value: -2 }],
            },
          ]
        : []),
    ];
    element.references = [{ id: 'cost', label: 'Cost', y: 1 }];
  }, given);
  if (given.before !== true) {
    await expect
      .poll(() => opened.page.locator('#buckets .chart-value:not([hidden])').first().isVisible())
      .toBe(true);
  }
  return opened;
}

/**
 * A chart of a distribution on the page: twenty delays between 0 and 10
 * seconds in five bins of two, with their mean and two quantiles marked.
 *
 * @param {'strip'} [shape]
 */
async function delays(shape) {
  const opened = await draw();
  await opened.page.evaluate((given) => {
    const element = /** @type {DistributionChart} */ (document.createElement('distribution-chart'));
    element.id = 'delays';
    const attributes = {
      label: 'Delay to fill',
      description: 'How long twenty fills took.',
      bins: '5',
      'x-label': 'Seconds',
      'count-label': 'Fills',
      'reserve-y': '000',
      ...(given ? { shape: given } : {}),
    };
    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, value);
    }
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Table of delays';
    const link = document.createElement('a');
    link.download = 'delays.csv';
    link.textContent = 'Download the delays';
    details.append(summary, link, document.createElement('table'));
    element.append(details);
    document.querySelector('#chart')?.after(element);
    element.domainX = [0, 10];
    // Eight in 0..2, six in 2..4, three in 4..6, two in 6..8 and one in 8..10.
    element.values = [
      0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.5, 1.9, 2, 2.5, 3, 3.2, 3.5, 3.9, 4, 5, 5.5, 6.5, 7, 9,
    ];
    element.statistics = [
      { id: 'mean', label: 'Mean', x: 3.1 },
      { id: 'p50', label: 'p50', x: 2.25 },
      { id: 'p90', label: 'p90', x: 6.55 },
      { id: 'far', label: 'Far', x: 40 },
    ];
  }, shape);
  await expect
    .poll(() => opened.page.locator('#delays .chart-axis-x text').first().textContent())
    .toBe('0');
  return opened;
}

/**
 * The text of a download a link starts.
 *
 * @param {Page} page
 * @param {Locator} link
 */
async function downloaded(page, link) {
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const stream = await download.createReadStream();
  let text = '';
  for await (const chunk of stream) {
    text += String(chunk);
  }
  return { name: download.suggestedFilename(), text };
}

/**
 * Marks each row of a chart's table with its place, so that a row which is
 * later still the element it was is told from one made since.
 *
 * @param {Locator} chart
 */
const markRows = (chart) =>
  chart.locator('tbody tr').evaluateAll((rows) => {
    rows.forEach((row, index) => row.setAttribute('data-kept', String(index)));
  });

/**
 * A chart's table as it stands, once the frame a change is drawn in has
 * passed: the cells of each row, and how many of the rows are the elements
 * `markRows` marked, each where it was.
 *
 * @param {Locator} chart
 */
const tableOf = (chart) =>
  chart.evaluate(async (element) => {
    await new Promise((done) => {
      requestAnimationFrame(() => requestAnimationFrame(done));
    });
    const rows = [...element.querySelectorAll('tbody tr')];
    return {
      rows: rows.map((row) => [...row.children].map((cell) => cell.textContent ?? '')),
      kept: rows.filter((row, index) => row.getAttribute('data-kept') === String(index)).length,
    };
  });

/**
 * Has a chart fill its table and its CSV whole, as it does when how its data
 * reads changes: its values are given the format they have.
 *
 * @param {Locator} chart
 */
const refill = (chart) =>
  chart.evaluate((element) => {
    const one = /** @type {LineChart} */ (element);
    const format = one.formatY;
    one.formatY = (value) => format(value);
  });

/**
 * Whether two boxes share no area, but for half a pixel.
 *
 * @param {{ left: number, right: number, top: number, bottom: number }} a
 * @param {{ left: number, right: number, top: number, bottom: number }} b
 */
const apart = (a, b) =>
  a.right <= b.left + 0.5 ||
  b.right <= a.left + 0.5 ||
  a.bottom <= b.top + 0.5 ||
  b.bottom <= a.top + 0.5;

/**
 * A line chart in a box, as a panel of performance shows one: a live run's
 * profit and loss falling to just below -50 and its simulated twin rising to
 * near 40, trade by trade, against a reference at zero, with end labels.
 *
 * @param {number} [width]
 */
async function performance(width) {
  const opened = await open(width);
  await opened.page.evaluate(() => {
    const box = document.createElement('section');
    box.className = 'box';
    box.id = 'panel';
    const chart = /** @type {LineChart} */ (document.createElement('line-chart'));
    chart.id = 'performance';
    chart.setAttribute('label', 'Profit and loss by trade');
    chart.setAttribute('x-label', 'Trade');
    chart.setAttribute('end-labels', '');
    chart.setAttribute('reserve-y', '-000.00');
    chart.setAttribute('reserve-end', 'Simulated -000.00');
    box.append(chart);
    document.querySelector('main')?.append(box);
    const live = [
      0, 6.2, -4.5, -12.8, -9.1, -21.4, -18.7, -30.2, -27.5, -38.9, -44.6, -41.2, -52.4,
    ];
    const simulated = [0, 8.1, 3.4, 12.6, 9.8, 18.2, 24.5, 21.3, 29.7, 35.2, 31.8, 38.6, 41.8];
    chart.formatY = (value) => value.toFixed(2);
    chart.series = [
      { id: 'live', label: 'Live', points: live.map((y, x) => ({ x, y })) },
      { id: 'simulated', label: 'Simulated', points: simulated.map((y, x) => ({ x, y })) },
    ];
    chart.references = [{ id: 'zero', label: 'Break-even', y: 0 }];
  });
  const chart = opened.page.locator('#performance');
  await expect.poll(() => chart.locator('.chart-axis-y text').count()).toBeGreaterThan(1);
  return { ...opened, chart };
}

/**
 * Gives the fixture's index two gaps, one written as null and one as a number
 * that is not finite, with one value alone between them: of its ten values the
 * third and the fifth are missing.
 *
 * @param {Locator} chart
 */
const gapped = (chart) =>
  chart.evaluate((element) => {
    const one = /** @type {LineChart} */ (element);
    one.series = one.series.map((series) =>
      series.id === 'index'
        ? {
            ...series,
            points: series.points.map((point, index) =>
              index === 2
                ? { ...point, y: null }
                : index === 4
                  ? { ...point, y: Number.NaN }
                  : point,
            ),
          }
        : series,
    );
  });

describe('a browser without Temporal', () => {
  it('runs the library, whose charts alone ask for it', async () => {
    const { context, page, problems } = await pages.open('toggle');
    await context.addInitScript(() => {
      Reflect.deleteProperty(globalThis, 'Temporal');
    });
    await page.reload();
    expect(await page.evaluate(() => 'Temporal' in globalThis)).toBe(false);
    // The last of the library's elements to be defined.
    expect(await page.evaluate(() => customElements.get('spark-line') !== undefined)).toBe(true);
    expect(problems).toEqual([]);
  });
});

describe('a line chart', () => {
  it('draws a smooth series as a curve through every point', async () => {
    const { page, problems } = await draw();
    const chart = page.locator('#chart');
    await page.evaluate(() => {
      const element = /** @type {LineChart} */ (document.querySelector('#chart'));
      element.series = element.series.map((s) =>
        s.id === 'index' ? { ...s, shape: 'smooth' } : s,
      );
    });
    const line = chart.locator('.chart-series [data-series="index"] .chart-line');
    // Ten points: a move to the first and a curve to each of the nine after it.
    await expect.poll(() => line.getAttribute('d')).toMatch(/^M[\d.,]+(C[\d.,]+){9}$/);
    expect(
      await chart.locator('.chart-series [data-series="index"] .chart-area').getAttribute('d'),
    ).toMatch(/^M[\d.,]+(C[\d.,]+){9}V[\d.]+H[\d.]+Z$/);
    // The curve ends where the line's marker stands: at its last point.
    const end = await line.evaluate((path) => {
      const shape = /** @type {SVGPathElement} */ (path);
      const point = shape.getPointAtLength(shape.getTotalLength());
      return [Math.round(point.x), Math.round(point.y)];
    });
    const marker = await chart
      .locator('.chart-series [data-series="index"] .chart-marker')
      .evaluate((path) => {
        const box = /** @type {SVGPathElement} */ (path).getBBox();
        return [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
      });
    expect(Math.abs((end[0] ?? 0) - (marker[0] ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((end[1] ?? 0) - (marker[1] ?? 0))).toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
  });

  it('draws its series, each with a dash and a marker of its own', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    expect(await chart.getByRole('img', { name: 'Index against the threshold' }).isVisible()).toBe(
      true,
    );
    expect(await chart.locator('svg desc').textContent()).toBe(
      "The index over five minutes, with each side's ask.",
    );
    const line = (/** @type {string} */ id) =>
      chart.locator(`.chart-series [data-series="${id}"] .chart-line`);
    // Ten points of a line, and steps for the asks.
    expect(await line('index').getAttribute('d')).toMatch(/^M[\d.,]+(L[\d.,]+){9}$/);
    expect(await line('ask-up').getAttribute('d')).toMatch(/^M[\d.,]+H[\d.]+V[\d.]+$/);
    expect(
      await chart.locator('.chart-series [data-series="index"] .chart-area').getAttribute('d'),
    ).toMatch(/Z$/);
    const styles = await chart.locator('.chart-series > g').evaluateAll((groups) =>
      groups.map((group) => {
        const path = /** @type {Element} */ (group.querySelector('.chart-line'));
        const marker = /** @type {SVGPathElement} */ (group.querySelector('.chart-marker'));
        const style = getComputedStyle(path);
        return {
          stroke: style.stroke,
          dash: style.strokeDasharray,
          // The marker's outline, apart from where it is: how long it is
          // around. A circle, a square and a diamond of one size differ in it.
          shape: Math.round(marker.getTotalLength()),
        };
      }),
    );
    expect(new Set(styles.map((s) => s.stroke)).size).toBe(3);
    expect(new Set(styles.map((s) => s.dash)).size).toBe(3);
    expect(new Set(styles.map((s) => s.shape)).size).toBe(3);
    // Each line is named at its end, with its last value.
    expect(await chart.locator('.chart-end-label:not(.chart-measure)').allTextContents()).toEqual([
      'Index 111.0',
      'Ask up 105.0',
      'Ask down 97.0',
    ]);
    // The axis is the zone's clock, from the span's first minute, with
    // seconds where it is wide enough for a tick every thirty.
    expect(await chart.locator('.chart-axis-x text').first().textContent()).toMatch(
      /^12:00(:00)? PM$/,
    );
  });

  it('draws the marker a series names, whatever its place among the series', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const outline = (/** @type {string} */ id) =>
      chart
        .locator(`.chart-series [data-series="${id}"] .chart-marker`)
        .evaluate((path) => Math.round(/** @type {SVGPathElement} */ (path).getTotalLength()));
    expect(await outline('ask-down')).not.toBe(await outline('ask-up'));
    await page.evaluate(() => {
      const element = /** @type {LineChart} */ (document.querySelector('#chart'));
      element.series = element.series.map((s) =>
        s.id === 'ask-down' ? { ...s, marker: 'square' } : s,
      );
    });
    const up = await outline('ask-up');
    await expect.poll(() => outline('ask-down')).toBe(up);
  });

  it('draws a series that is not listed, and names it nowhere else', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await chart.locator('details summary').click();
    await expect
      .poll(() => chart.locator('thead th').allTextContents())
      .toEqual(['Time', 'Index', 'Ask up', 'Ask down']);
    await page.evaluate(() => {
      const element = /** @type {LineChart} */ (document.querySelector('#chart'));
      element.series = element.series.map((s) =>
        s.id === 'ask-down' ? { ...s, listed: false } : s,
      );
    });
    // Drawn, with its line, and in none of the places that name the series.
    await expect
      .poll(() => chart.locator('thead th').allTextContents())
      .toEqual(['Time', 'Index', 'Ask up']);
    expect(
      await chart.locator('.chart-series [data-series="ask-down"] .chart-line').getAttribute('d'),
    ).toMatch(/^M/);
    expect(await chart.locator('.chart-legend li').count()).toBe(2);
    expect(await chart.locator('.chart-legend').textContent()).not.toContain('Ask down');
    // A point appended to it adds no row.
    const rows = await chart.locator('tbody tr').count();
    await page.evaluate(() => {
      const element = /** @type {LineChart} */ (document.querySelector('#chart'));
      element.appendPoints('ask-down', { x: Date.UTC(2030, 0, 1), y: 97 });
    });
    await settle(page);
    expect(await chart.locator('tbody tr').count()).toBe(rows);
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('Home');
    await expect
      .poll(() => chart.getByRole('status').textContent())
      .toBe('May 1, 2026, 12:00:00 PM, Index 100.0, Ask up 102.0');
    expect(await chart.locator('.chart-crosshair .chart-marker').count()).toBe(2);
  });

  it('marks the threshold, the band, the shaded range and the present moment', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    // 105 on an axis from 96 to 112, in the plot's upper half.
    expect(await chart.locator('[data-reference="threshold"] line:not([hidden])').count()).toBe(1);
    expect(await chart.locator('[data-reference="threshold"] rect').isHidden()).toBe(true);
    expect(await chart.locator('[data-reference="threshold"] text').textContent()).toBe(
      'Threshold',
    );
    expect(await chart.locator('[data-reference="band"] rect').isVisible()).toBe(true);
    const places = await chart.evaluate((element) => {
      const number = (/** @type {string} */ selector, /** @type {string} */ name) =>
        Number(element.querySelector(selector)?.getAttribute(name));
      return {
        gridLeft: number('.chart-grid line', 'x1'),
        gridRight: number('.chart-grid line', 'x2'),
        rangeLeft: number('[data-range="last-minute"] rect', 'x'),
        rangeWidth: number('[data-range="last-minute"] rect', 'width'),
        now: number('.chart-now-line', 'x1'),
      };
    });
    const plot = places.gridRight - places.gridLeft;
    // The last minute of five is the last fifth of the plot, and now is at nine tenths.
    expect(places.rangeWidth).toBeCloseTo(plot / 5, 0);
    expect(places.rangeLeft + places.rangeWidth).toBeCloseTo(places.gridRight, 0);
    expect(places.now).toBeCloseTo(places.gridLeft + plot * 0.9, 0);
    expect(await chart.locator('.chart-now').isVisible()).toBe(true);
    // A moment outside the axis is not marked.
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).now = start + 600_000;
    }, START);
    await expect.poll(() => chart.locator('.chart-now').isHidden()).toBe(true);
  });

  it('moves a crosshair by position from the keyboard, and the status reads each one', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const status = chart.getByRole('status');
    expect(await chart.locator('.chart-crosshair').isHidden()).toBe(true);
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('End');
    await expect.poll(() => chart.locator('.chart-crosshair').isVisible()).toBe(true);
    await expect.poll(() => status.textContent()).toBe('May 1, 2026, 12:04:30 PM, Index 111.0');
    await page.keyboard.press('Home');
    await expect
      .poll(() => status.textContent())
      .toBe('May 1, 2026, 12:00:00 PM, Index 100.0, Ask up 102.0, Ask down 99.0');
    expect(await chart.locator('.chart-crosshair .chart-marker').count()).toBe(3);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => status.textContent()).toBe('May 1, 2026, 12:00:30 PM, Index 101.0');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => status.textContent()).toMatch(/^May 1, 2026, 12:00:00 PM/);
    await page.keyboard.press('PageUp');
    await expect.poll(() => status.textContent()).toBe('May 1, 2026, 12:00:30 PM, Index 101.0');
    await page.keyboard.press('Escape');
    await expect.poll(() => status.textContent()).toBe('');
    expect(await chart.locator('.chart-crosshair').isHidden()).toBe(true);
  });

  it('moves the crosshair to the position nearest the pointer, and the page hears of it', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await chart.evaluate((element) => {
      element.addEventListener('crosshair', (event) => {
        const detail = /** @type {CustomEvent<{ index: number } | null>} */ (event).detail;
        element.setAttribute('data-heard', detail ? String(detail.index) : 'none');
      });
    });
    const box = await chart.locator('.chart-grid line').first().boundingBox();
    if (!box) {
      throw new Error('the grid is not drawn');
    }
    // A little right of the plot's left edge: the first position.
    await page.mouse.move(box.x + 2, box.y);
    await expect.poll(() => chart.getAttribute('data-heard')).toBe('0');
    await expect
      .poll(() => chart.getByRole('status').textContent())
      .toMatch(/^May 1, 2026, 12:00:00 PM, Index 100\.0/);
    // Past its right edge: the last.
    await page.mouse.move(box.x + box.width - 1, box.y);
    await expect.poll(() => chart.getAttribute('data-heard')).toBe('9');
  });

  it('tells the page of each drawing, once the picture is as that frame leaves it', async () => {
    const { page } = await draw();
    const heard = await page.locator('#chart').evaluate(async (element, start) => {
      const chart = /** @type {LineChart} */ (element);
      const line = /** @type {Element} */ (
        element.querySelector('.chart-series [data-series="index"] .chart-line')
      );
      const frames = () =>
        new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
      /** @type {Array<string | null>} */
      const drawn = [];
      // The event reaches the page from the chart it tells of.
      document.body.addEventListener('draw', (event) => {
        if (event.target === element) {
          drawn.push(line.getAttribute('d'));
        }
      });
      await frames();
      const idle = drawn.length;
      const before = line.getAttribute('d');
      // Two changes are one drawing, in the next frame and not before it.
      chart.appendPoints('index', { x: start + 285_000, y: 112 });
      chart.now = start + 285_000;
      const pending = drawn.length;
      await frames();
      return {
        idle,
        pending,
        drawings: drawn.length,
        changed: drawn[0] !== before,
        current: drawn[0] === line.getAttribute('d'),
      };
    }, START);
    expect(heard).toEqual({ idle: 0, pending: 0, drawings: 1, changed: true, current: true });
  });

  it('holds the same data in its table and its CSV', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    // Closed, the table is not filled; opened, it is.
    expect(await chart.locator('tbody tr').count()).toBe(0);
    await chart.locator('summary').click();
    await expect
      .poll(() => chart.locator('thead th').allTextContents())
      .toEqual(['Time', 'Index', 'Ask up', 'Ask down']);
    expect(await chart.locator('tbody tr').count()).toBe(10);
    expect(await chart.locator('tbody tr').first().locator('th, td').allTextContents()).toEqual([
      'May 1, 2026, 12:00:00 PM',
      '100.0',
      '102.0',
      '99.0',
    ]);
    expect(await chart.locator('tbody tr').nth(1).locator('th, td').allTextContents()).toEqual([
      'May 1, 2026, 12:00:30 PM',
      '101.0',
      '',
      '',
    ]);
    const { name, text } = await downloaded(
      page,
      chart.getByRole('link', { name: 'Download as CSV' }),
    );
    expect(name).toBe('chart.csv');
    const lines = text.split('\r\n');
    expect(lines.slice(0, 3)).toEqual([
      'Time,Index,Ask up,Ask down',
      '2026-05-01T12:00:00.000Z,100,102,99',
      '2026-05-01T12:00:30.000Z,101,,',
    ]);
    expect(lines).toHaveLength(12);
  });

  it('breaks a line and its area at a gap, and draws a value alone between two gaps as a dash', async () => {
    const { page, problems } = await draw();
    const chart = page.locator('#chart');
    await gapped(chart);
    const line = chart.locator('.chart-series [data-series="index"] .chart-line');
    const area = chart.locator('.chart-series [data-series="index"] .chart-area');
    // Two values, a gap, a value alone, a gap, and five values: three runs, the middle one a dash.
    await expect
      .poll(() => line.getAttribute('d'))
      .toMatch(/^M[\d.,]+L[\d.,]+M[\d.,]+m-1,0h2M[\d.,]+(L[\d.,]+){4}$/);
    expect(await area.getAttribute('d')).toMatch(
      /^M[\d.,]+L[\d.,]+V[\d.]+H[\d.]+ZM[\d.,]+V[\d.]+H[\d.]+ZM[\d.,]+(L[\d.,]+){4}V[\d.]+H[\d.]+Z$/,
    );
    // What is painted: the positions are evenly apart, and each run starts at one of them, the
    // first, the fourth and the sixth, so each is found from the first two runs' starts.
    const painted = () =>
      chart.evaluate((element) => {
        const group = element.querySelector('.chart-series [data-series="index"]');
        const stroke = /** @type {SVGPathElement} */ (group?.querySelector('.chart-line'));
        const fill = /** @type {SVGPathElement} */ (group?.querySelector('.chart-area'));
        const picture = /** @type {SVGSVGElement} */ (element.querySelector('svg.chart'));
        const d = stroke.getAttribute('d') ?? '';
        const [first, alone] = [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)/g)].map((match) => [
          Number(match[1]),
          Number(match[2]),
        ]);
        const step = ((alone?.[0] ?? 0) - (first?.[0] ?? 0)) / 3;
        const height = picture.getBoundingClientRect().height;
        /**
         * Whether any of a column of the picture, a pixel apart, is in a
         * path's stroke or fill; the fill half a pixel on, where a region
         * with no width has nothing.
         */
        const column = (/** @type {number} */ position, /** @type {boolean} */ filled) => {
          const x = (first?.[0] ?? 0) + position * step + (filled ? 0.5 : 0);
          for (let y = 0; y <= height; y += 1) {
            const point = new DOMPoint(x, y);
            if (filled ? fill.isPointInFill(point) : stroke.isPointInStroke(point)) {
              return true;
            }
          }
          return false;
        };
        return {
          stroke: getComputedStyle(stroke).stroke,
          // Halfway into the first run, at each gap, at the value alone, and inside the last run.
          line: [0.5, 2, 3, 4, 6.5].map((position) => column(position, false)),
          area: [0.5, 2, 3, 4, 6.5].map((position) => column(position, true)),
          alone: alone ? stroke.isPointInStroke(new DOMPoint(alone[0], alone[1])) : false,
        };
      });
    const drawn = await painted();
    expect(drawn.line).toEqual([true, false, true, false, true]);
    expect(drawn.area).toEqual([true, false, false, false, true]);
    expect(drawn.alone).toBe(true);
    // A gap is no value: the axis is left to the values there are, and does not reach to zero.
    expect(
      Number(await chart.locator('.chart-axis-y text').first().textContent()),
    ).toBeGreaterThanOrEqual(95);
    // The end label reads the last value, and a line that ends at a gap is marked at its last value.
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).appendPoints('index', { x: start + 300_000, y: null });
    }, START);
    await settle(page);
    expect(await chart.locator('.chart-end-label:not(.chart-measure)').first().textContent()).toBe(
      'Index 111.0',
    );
    expect(await line.getAttribute('d')).toMatch(/M[\d.,]+(L[\d.,]+){4}$/);
    // A curve breaks at the same places, and the dash is the same under forced colors.
    await chart.evaluate((element) => {
      const one = /** @type {LineChart} */ (element);
      one.series = one.series.map((s) => (s.id === 'index' ? { ...s, shape: 'smooth' } : s));
    });
    await expect
      .poll(() => line.getAttribute('d'))
      .toMatch(/^M[\d.,]+C[\d.,]+M[\d.,]+m-1,0h2M[\d.,]+(C[\d.,]+){4}$/);
    const curved = await painted();
    expect(curved.line).toEqual([true, false, true, false, true]);
    expect(curved.area).toEqual([true, false, false, false, true]);
    await page.emulateMedia({ forcedColors: 'active' });
    const forced = await painted();
    expect(forced.stroke).not.toBe(drawn.stroke);
    expect(forced.line).toEqual([true, false, true, false, true]);
    expect(forced.alone).toBe(true);
    expect(problems).toEqual([]);
  });

  it('has a gap in its table and its CSV as a position with no value, and the crosshair stops at it', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await gapped(chart);
    await chart.locator('summary').click();
    // A position every series has a gap or nothing at keeps its row, and so there are ten.
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(10);
    const filled = await tableOf(chart);
    expect(filled.rows.slice(1, 5)).toEqual([
      ['May 1, 2026, 12:00:30 PM', '101.0', '', ''],
      ['May 1, 2026, 12:01:00 PM', '', '', ''],
      ['May 1, 2026, 12:01:30 PM', '102.0', '', ''],
      ['May 1, 2026, 12:02:00 PM', '', '105.0', ''],
    ]);
    const link = chart.getByRole('link', { name: 'Download as CSV' });
    expect((await downloaded(page, link)).text.split('\r\n').slice(2, 6)).toEqual([
      '2026-05-01T12:00:30.000Z,101,,',
      '2026-05-01T12:01:00.000Z,,,',
      '2026-05-01T12:01:30.000Z,102,,',
      '2026-05-01T12:02:00.000Z,,105,',
    ]);
    // The crosshair stops at a gap, reads the series that have a value there, and tells the page of the gap.
    await chart.evaluate((element) => {
      element.addEventListener('crosshair', (event) => {
        const detail = /** @type {CustomEvent<CrosshairPosition | null>} */ (event).detail;
        element.setAttribute(
          'data-gaps',
          detail ? detail.gaps.map((series) => series.id).join() : 'none',
        );
        element.setAttribute(
          'data-values',
          detail ? detail.entries.map((entry) => entry.series.id).join() : 'none',
        );
      });
    });
    const status = chart.getByRole('status');
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => status.textContent()).toBe('May 1, 2026, 12:00:30 PM, Index 101.0');
    expect(await chart.getAttribute('data-gaps')).toBe('');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => status.textContent()).toBe('May 1, 2026, 12:01:00 PM');
    expect(await chart.getAttribute('data-gaps')).toBe('index');
    expect(await chart.getAttribute('data-values')).toBe('');
    // Its line is drawn there, with no marker on it.
    expect(await chart.locator('.chart-crosshair').getAttribute('hidden')).toBeNull();
    expect(await chart.locator('.chart-crosshair .chart-marker').count()).toBe(0);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => status.textContent()).toBe('May 1, 2026, 12:02:00 PM, Ask up 105.0');
    expect(await chart.getAttribute('data-gaps')).toBe('index');
    expect(await chart.getAttribute('data-values')).toBe('ask-up');
    expect(await chart.locator('.chart-crosshair .chart-marker').count()).toBe(1);
    // A page reads a gap out in its own words.
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).announce = (position) =>
        position.gaps.map((series) => `${series.label} has no value`).join(', ');
    });
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => status.textContent()).toBe('Index has no value');
    await page.keyboard.press('Escape');
    // A gap appended adds its row and its record, and the rows before it stay the elements they were.
    await markRows(chart);
    await chart.evaluate((element, start) => {
      const one = /** @type {LineChart} */ (element);
      one.appendPoints('index', { x: start + 300_000, y: null });
      one.appendPoints('index', { x: start + 330_000, y: 110 });
    }, START);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(12);
    const appended = await tableOf(chart);
    expect(appended.kept).toBe(10);
    expect(appended.rows.slice(-2)).toEqual([
      ['May 1, 2026, 12:05:00 PM', '', '', ''],
      ['May 1, 2026, 12:05:30 PM', '110.0', '', ''],
    ]);
    const file = (await downloaded(page, link)).text;
    expect(file).toBe(await chart.evaluate((element) => /** @type {LineChart} */ (element).csv));
    expect(file.split('\r\n').slice(-3)).toEqual([
      '2026-05-01T12:05:00.000Z,,,',
      '2026-05-01T12:05:30.000Z,110,,',
      '',
    ]);
    // Filled whole, the table reads the same.
    await refill(chart);
    const whole = await tableOf(chart);
    expect(whole.kept).toBe(0);
    expect(whole.rows).toEqual(appended.rows);
  });

  it("refreshes its open table's heading when its x-label changes", async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await chart.locator('summary').click();
    await expect.poll(() => chart.locator('thead th').first().textContent()).toBe('Time');
    await chart.evaluate((element) => element.setAttribute('x-label', 'Moment'));
    await expect.poll(() => chart.locator('thead th').first().textContent()).toBe('Moment');
  });

  it('adds the segment and the row of a point appended to a drawn line', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const line = chart.locator('.chart-series [data-series="index"] .chart-line');
    await chart.locator('summary').click();
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(10);
    const before = (await line.getAttribute('d')) ?? '';
    await chart.evaluate((element, start) => {
      // Within the vertical axis as it stands, so the axes do not move.
      /** @type {LineChart} */ (element).appendPoints('index', { x: start + 300_000, y: 110 });
    }, START);
    await expect.poll(() => line.getAttribute('d')).toMatch(/^M[\d.,]+(L[\d.,]+){10}$/);
    const after = (await line.getAttribute('d')) ?? '';
    expect(after.startsWith(before)).toBe(true);
    expect(await chart.locator('.chart-end-label:not(.chart-measure)').first().textContent()).toBe(
      'Index 110.0',
    );
    expect(await chart.locator('tbody tr').count()).toBe(11);
  });

  it('leaves its table and its CSV as they are when it is renamed, or an attribute is written as it was', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const link = chart.getByRole('link', { name: 'Download as CSV' });
    await chart.locator('summary').click();
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(10);
    await markRows(chart);
    const address = await link.getAttribute('href');
    await chart.evaluate((element) => {
      element.setAttribute('label', 'Renamed');
      element.setAttribute('description', 'Described again.');
      element.setAttribute('x-label', element.getAttribute('x-label') ?? '');
      element.toggleAttribute('end-labels', true);
    });
    const renamed = await tableOf(chart);
    expect(renamed.kept).toBe(10);
    expect(await link.getAttribute('href')).toBe(address);
    expect(await chart.locator('svg title').textContent()).toBe('Renamed');
    expect(await chart.locator('svg desc').textContent()).toBe('Described again.');
    expect(await chart.getByRole('img', { name: 'Renamed' }).count()).toBe(1);
    // An attribute the data is read by, written anew, fills them whole.
    await chart.evaluate((element) => element.setAttribute('x-label', 'Moment'));
    const read = await tableOf(chart);
    expect(read.kept).toBe(0);
    expect(read.rows).toEqual(renamed.rows);
    expect(await chart.locator('thead th').first().textContent()).toBe('Moment');
    expect(await link.getAttribute('href')).not.toBe(address);
  });

  it('adds the row of a point appended to a long table, and leaves the other rows the elements they were', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    const link = chart.getByRole('link', { name: 'Download as CSV' });
    await chart.locator('summary').click();
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(3601);
    await markRows(chart);
    await chart.evaluate(
      (element, at) => {
        /** @type {LineChart} */ (element).appendPoints('index', { x: at, y: 111 });
      },
      START + HOUR + 1000,
    );
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(3602);
    // The hour's rows are the rows they were, and the point's row follows them.
    const appended = await tableOf(chart);
    expect(appended.kept).toBe(3601);
    expect(appended.rows.at(-1)).toEqual(['May 1, 2026, 1:00:01 PM', '111.0']);
    // The CSV has the point's record after the hour's.
    const file = await downloaded(page, link);
    expect(file.text).toBe(
      await chart.evaluate((element) => /** @type {LineChart} */ (element).csv),
    );
    expect(file.text.split('\r\n').slice(-3)).toEqual([
      `2026-05-01T13:00:00.000Z,${105 + 10 * Math.sin(3600 / 40)}`,
      '2026-05-01T13:00:01.000Z,111',
      '',
    ]);
    // Filled whole, the table is of rows made anew that read the same, and the CSV is the same file.
    await refill(chart);
    const whole = await tableOf(chart);
    expect(whole.kept).toBe(0);
    expect(whole.rows).toEqual(appended.rows);
    expect((await downloaded(page, link)).text).toBe(file.text);
  });

  it('writes a point at the last position into its row, and fills the table whole where its rows are not its last', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const link = chart.getByRole('link', { name: 'Download as CSV' });
    /**
     * @param {string} id
     * @param {number} after Seconds after the chart's start.
     * @param {number} y
     */
    const append = (id, after, y) =>
      chart.evaluate(
        (element, { id, x, y }) => /** @type {LineChart} */ (element).appendPoints(id, { x, y }),
        { id, x: START + after * 1000, y },
      );
    /** The table and the CSV are what a chart filling them whole writes. */
    const whole = async () => {
      const table = await tableOf(chart);
      const file = await downloaded(page, link);
      expect(file.text).toBe(
        await chart.evaluate((element) => /** @type {LineChart} */ (element).csv),
      );
      await refill(chart);
      const anew = await tableOf(chart);
      expect(anew.kept).toBe(0);
      expect(anew.rows).toEqual(table.rows);
      expect((await downloaded(page, link)).text).toBe(file.text);
    };
    await chart.locator('summary').click();
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(10);
    await markRows(chart);
    // A new position is a new row.
    await append('index', 300, 110);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(11);
    expect((await tableOf(chart)).kept).toBe(10);
    // Another series' point at that position, in a later frame, is written into the row.
    await markRows(chart);
    await append('ask-up', 300, 106);
    await expect
      .poll(async () => (await tableOf(chart)).rows.at(-1))
      .toEqual(['May 1, 2026, 12:05:00 PM', '110.0', '106.0', '']);
    expect((await tableOf(chart)).kept).toBe(11);
    await whole();
    // A table in a closed disclosure is given, as it opens, the rows that came while it was closed.
    await markRows(chart);
    await chart.locator('summary').click();
    await append('index', 330, 111);
    await append('ask-down', 330, 96);
    await append('index', 360, 109);
    expect((await tableOf(chart)).rows).toHaveLength(11);
    await chart.locator('summary').click();
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(13);
    const opened = await tableOf(chart);
    expect(opened.kept).toBe(11);
    expect(opened.rows.slice(-2)).toEqual([
      ['May 1, 2026, 12:05:30 PM', '111.0', '', '96.0'],
      ['May 1, 2026, 12:06:00 PM', '109.0', '', ''],
    ]);
    await whole();
    // A point before the last position has its row among the others: the table is filled whole.
    await markRows(chart);
    await append('ask-down', 200, 98);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(14);
    const among = await tableOf(chart);
    expect(among.kept).toBe(0);
    expect(among.rows[7]).toEqual(['May 1, 2026, 12:03:20 PM', '', '', '98.0']);
    await whole();
    // A table the page put in the place of the one the chart filled is filled whole.
    await chart.evaluate((element) => {
      element.querySelector('table')?.replaceWith(document.createElement('table'));
    });
    await append('index', 390, 108);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(15);
    expect(await chart.locator('thead th').allTextContents()).toEqual([
      'Time',
      'Index',
      'Ask up',
      'Ask down',
    ]);
    await whole();
    // An axis turned round has its table and its CSV in the other order.
    await markRows(chart);
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).domainX = [start + 400_000, start];
    }, START);
    await expect
      .poll(async () => (await tableOf(chart)).rows[0])
      .toEqual(['May 1, 2026, 12:06:30 PM', '108.0', '', '']);
    expect((await tableOf(chart)).kept).toBe(0);
    // There a point at the end is one at a lower position.
    await markRows(chart);
    await append('index', -30, 99);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(16);
    const turned = await tableOf(chart);
    expect(turned.kept).toBe(15);
    expect(turned.rows.at(-1)).toEqual(['May 1, 2026, 11:59:30 AM', '99.0', '', '']);
    await whole();
  });

  it('keeps the rows of a table that names the marks as points are appended around the rows of marks alone', async () => {
    const { page } = await countdown({ 'marks-label': 'Event' });
    const chart = page.locator('#countdown');
    /**
     * @param {string} id
     * @param {number} x
     * @param {number} y
     */
    const append = (id, x, y) =>
      chart.evaluate(
        (element, { id, x, y }) => /** @type {LineChart} */ (element).appendPoints(id, { x, y }),
        { id, x, y },
      );
    /** @param {number} x */
    const mark = (x) =>
      chart.evaluate((element, x) => {
        const one = /** @type {LineChart} */ (element);
        one.marks = [...one.marks, { id: `ahead-${x}`, label: `Ahead ${x}`, x, y: 0.5 }];
      }, x);
    /** The table is what a chart filling it whole writes, and reads as the CSV does. */
    const whole = async () => {
      const table = await tableOf(chart);
      const records = await chart.evaluate((element) =>
        /** @type {LineChart} */ (element).csv.trim().split('\r\n'),
      );
      expect(table.rows.map((row) => `${row[0]},${row[3]}`)).toEqual(
        records.slice(1).map((record) => `${record.split(',')[0]},${record.split(',')[3]}`),
      );
      await refill(chart);
      const anew = await tableOf(chart);
      expect(anew.kept).toBe(0);
      expect(anew.rows).toEqual(table.rows);
    };
    // A table the page adds is filled when the chart is next drawn.
    await chart.evaluate((element) => element.append(document.createElement('table')));
    await refill(chart);
    // The marks at 400 and at 100 are at no position of the series, and have rows of their own.
    await expect
      .poll(async () => (await tableOf(chart)).rows.map((row) => row[0]))
      .toEqual(['400', '300', '240', '180', '120', '100', '90']);
    // A point beyond every row adds its own.
    await markRows(chart);
    await append('up', 60, 0.95);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(8);
    const added = await tableOf(chart);
    expect(added.kept).toBe(7);
    expect(added.rows.at(-1)).toEqual(['60', '0.95', '', '']);
    await whole();
    // A point at the position of a mark still to come is written into the mark's row.
    await mark(30);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(9);
    await markRows(chart);
    await append('down', 30, 0.1);
    await expect
      .poll(async () => (await tableOf(chart)).rows.at(-1))
      .toEqual(['30', '', '0.10', 'Ahead 30']);
    expect((await tableOf(chart)).kept).toBe(9);
    await whole();
    // A point before the row of a mark still to come has its row among the others.
    await mark(10);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(10);
    await markRows(chart);
    await append('up', 20, 0.97);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(11);
    const among = await tableOf(chart);
    expect(among.kept).toBe(0);
    expect(among.rows.slice(-3)).toEqual([
      ['30', '', '0.10', 'Ahead 30'],
      ['20', '0.97', '', ''],
      ['10', '', '', 'Ahead 10'],
    ]);
    await whole();
  });

  it('writes changed text into the node that holds it, changing no list of children', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('End');
    await expect.poll(() => chart.getByRole('status').textContent()).not.toBe('');
    const written = await chart.evaluate((element) => {
      const parts = ['title', 'desc', '[role="status"]'].map(
        (selector) => /** @type {Element} */ (element.querySelector(selector)),
      );
      const nodes = parts.map((part) => part.firstChild);
      const observer = new MutationObserver(() => {});
      for (const part of parts) {
        observer.observe(part, { childList: true });
      }
      element.setAttribute('label', 'Renamed');
      element.setAttribute('description', 'Described again.');
      element
        .querySelector('svg.chart')
        ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      return {
        lists: observer.takeRecords().length,
        same: parts.every((part, index) => part.firstChild === nodes[index]),
        text: parts.map((part) => part.textContent),
      };
    });
    expect(written).toEqual({
      lists: 0,
      same: true,
      text: [
        'Renamed',
        'Described again.',
        'May 1, 2026, 12:00:00 PM, Index 100.0, Ask up 102.0, Ask down 99.0',
      ],
    });
    // Text put away leaves nothing behind, and text that comes back is whole.
    await page.keyboard.press('Escape');
    expect(await chart.getByRole('status').evaluate((status) => status.childNodes.length)).toBe(0);
    await page.keyboard.press('End');
    await expect
      .poll(() => chart.getByRole('status').textContent())
      .toBe('May 1, 2026, 12:04:30 PM, Index 111.0');
  });

  it('moves nothing because data arrived: the box and the gutters stay as they are', async () => {
    const { page } = await draw();
    // A chart of its own, measured before it has any data.
    await page.evaluate(() => {
      const chart = document.createElement('line-chart');
      chart.id = 'still';
      chart.setAttribute('label', 'Still');
      chart.setAttribute('end-labels', '');
      chart.setAttribute('reserve-y', '000,000.0');
      chart.setAttribute('reserve-end', 'Total 000,000.0');
      chart.setAttribute('aria-busy', 'true');
      document.querySelector('#chart')?.after(chart);
    });
    const still = page.locator('#still');
    const measure = () => measureBoxes(still, { next: true });
    const before = await measure();
    // The plot is laid out before there is anything to draw in it.
    expect(before).toMatch(/"plot":\["\d+","-?\d+","\d+","\d+"\]/);
    // Loading and empty, it names no axis.
    expect(await still.locator('.chart-axis-y text').count()).toBe(0);
    await still.evaluate((element) => {
      element.removeAttribute('aria-busy');
      const chart = /** @type {LineChart} */ (element);
      chart.formatY = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 1 });
      chart.series = [
        {
          id: 'total',
          label: 'Total',
          shape: 'step',
          points: [
            { x: 0, y: 1 },
            { x: 1, y: 2.5 },
          ],
        },
      ];
    });
    const end = still.locator('.chart-end-label:not(.chart-measure)');
    await expect.poll(() => end.textContent()).toBe('Total 2.5');
    expect(await measure()).toBe(before);
    // The values grow a thousandfold, and the labels with them: the axis
    // changes inside the plot.
    await still.evaluate((element) => {
      /** @type {LineChart} */ (element).appendPoints(
        'total',
        { x: 2, y: 2500 },
        { x: 3, y: 98_765.4 },
      );
    });
    await expect.poll(() => end.textContent()).toBe('Total 98,765.4');
    expect(await still.locator('.chart-axis-y text').last().textContent()).toBe('100,000.0');
    expect(await measure()).toBe(before);
    // The table is shown by a person's act alone.
    expect(await page.locator('#chart details').getAttribute('open')).toBeNull();
  });

  it('hugs values just past a round number, with as many ticks as its height has room for', async () => {
    const { page, chart } = await performance();
    const ticks = () => chart.locator('.chart-axis-y text').allTextContents();
    // In steps of 20, not of 50 out to -100, with the reference at zero among them.
    expect(await ticks()).toEqual([
      '-60.00',
      '-40.00',
      '-20.00',
      '0.00',
      '20.00',
      '40.00',
      '60.00',
    ]);
    // A shorter picture has room for fewer ticks, still around every value and zero.
    await chart.evaluate((element) => {
      element.querySelector('svg')?.style.setProperty('block-size', '8rem');
    });
    await expect.poll(async () => (await ticks()).length).toBeLessThan(7);
    const short = (await ticks()).map(Number);
    expect(short).toContain(0);
    expect(short[0]).toBeLessThanOrEqual(-52.4);
    expect(short.at(-1)).toBeGreaterThanOrEqual(41.8);
    // Values all below zero keep a reference at zero in view, at the axis' end.
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).series = [
        { id: 'live', label: 'Live', points: [-12.5, -30.2, -52.4].map((y, x) => ({ x, y })) },
      ];
    });
    await expect.poll(async () => (await ticks()).at(-1)).toBe('0.00');
    expect(Number((await ticks())[0])).toBeLessThanOrEqual(-52.4);
    await settle(page);
  });

  it('sets the value of an end label under its name where the chart is narrow, and keeps its words whole', async () => {
    for (const width of [320, 393]) {
      const { page, chart } = await performance(width);
      const ends = chart.locator('.chart-series .chart-end-label');
      await expect.poll(() => ends.allTextContents()).toEqual(['Live -52.40', 'Simulated 41.80']);
      const lines = await ends.evaluateAll((labels) =>
        labels.map((label) =>
          [...label.querySelectorAll('tspan')].map((line) => line.getAttribute('y')),
        ),
      );
      for (const [name, value] of lines) {
        expect(name).not.toBeNull();
        expect(value).not.toBeNull();
        expect(Number(value)).toBeGreaterThan(Number(name));
      }
      const [live, simulated] = await ends.evaluateAll((labels) =>
        labels.map((label) => {
          const rect = label.getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        }),
      );
      expect(live && simulated && apart(live, simulated)).toBe(true);
      await page.close();
    }
    // A wide chart has room for each on one line.
    const { chart } = await performance(900);
    const ends = chart.locator('.chart-series .chart-end-label');
    await expect.poll(() => ends.allTextContents()).toEqual(['Live -52.40', 'Simulated 41.80']);
    expect(await chart.locator('.chart-end-label tspan[y]').count()).toBe(0);
  });

  it('draws its halos and the rings of its markers in the surface of the box it sits in', async () => {
    const { page, chart } = await performance();
    const surfaces = () =>
      page.evaluate(() => {
        const read = (/** @type {string} */ selector, /** @type {string} */ name) => {
          const element = document.querySelector(selector);
          return element ? getComputedStyle(element).getPropertyValue(name) : null;
        };
        return {
          chart: read('#performance', '--chart-surface'),
          box: read('#panel', '--surface'),
          root: read(':root', '--surface'),
          page: read('#chart', '--chart-surface'),
        };
      });
    const outside = await surfaces();
    expect(outside.chart).toBe(outside.box);
    expect(outside.chart).not.toBe(outside.root);
    // A chart on the page itself takes the page's.
    expect(outside.page).toBe(outside.root);
    // In a box inside a box, the inner box's.
    await chart.evaluate((element) => {
      const inner = document.createElement('div');
      inner.className = 'box';
      inner.id = 'inner';
      element.before(inner);
      inner.append(element);
    });
    const nested = await page.evaluate(() => ({
      chart: getComputedStyle(
        /** @type {Element} */ (document.querySelector('#performance')),
      ).getPropertyValue('--chart-surface'),
      inner: getComputedStyle(
        /** @type {Element} */ (document.querySelector('#inner')),
      ).getPropertyValue('--surface'),
      outer: getComputedStyle(
        /** @type {Element} */ (document.querySelector('#panel')),
      ).getPropertyValue('--surface'),
    }));
    expect(nested.chart).toBe(nested.inner);
    expect(nested.chart).not.toBe(nested.outer);
  });

  it('moves, resizes and clips nothing on the page as points are appended', async () => {
    const { page } = await draw();
    await settle(page);
    /** Every box under the page's main region, and the layout shifts since the watch began. */
    const snapshot = () =>
      page.evaluate(async () => {
        await new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
        /** @type {Record<string, Array<number>>} */
        const found = {};
        /**
         * @param {Element} element
         * @param {string} key
         */
        const visit = (element, key) => {
          const rect = element.getBoundingClientRect();
          found[key] = [rect.x, rect.y, rect.width, rect.height];
          // An SVG's children are its marks: they move inside the chart's fixed box.
          if (element instanceof SVGElement) {
            return;
          }
          [...element.children].forEach((child, index) => {
            if (child.getClientRects().length > 0) {
              visit(child, `${key} > ${child.localName}:${index}`);
            }
          });
        };
        visit(/** @type {Element} */ (document.querySelector('main')), 'main');
        return found;
      });
    await page.evaluate(() => {
      /** @type {Array<number>} */
      const shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          shifts.push(/** @type {PerformanceEntry & { value: number }} */ (entry).value);
        }
      }).observe({ type: 'layout-shift' });
      Object.assign(window, { shifts });
    });
    const before = await snapshot();
    const chart = page.locator('#chart');
    const end = chart.locator('.chart-end-label:not(.chart-measure)').first();
    // A point a second within the axis, then one past its top, then the spark line's.
    for (const [i, y] of [110, 112, 140, 98].entries()) {
      await chart.evaluate(
        (element, point) => /** @type {LineChart} */ (element).appendPoints('index', point),
        { x: START + 300_000 + i * 1000, y },
      );
      await expect.poll(() => end.textContent()).toBe(`Index ${y.toFixed(1)}`);
      expect(await snapshot()).toEqual(before);
    }
    await page.locator('#spark').evaluate((element) => {
      /** @type {SparkLine} */ (element).appendPoints({ x: 6, y: 12 }, { x: 7, y: 1000 });
    });
    expect(await snapshot()).toEqual(before);
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('line-chart, spark-line')]
        .filter(
          (slot) => slot.scrollWidth > slot.clientWidth || slot.scrollHeight > slot.clientHeight,
        )
        .map((slot) => slot.id),
    );
    expect(clipped).toEqual([]);
    expect(await page.evaluate(() => /** @type {any} */ (window).shifts)).toEqual([]);
  });

  it('runs backwards for the lines, the ticks and the crosshair when its domain is given highest first', async () => {
    const { page } = await countdown();
    const chart = page.locator('#countdown');
    // The labels count down across the picture, and 300 seconds left is at the plot's left edge.
    const ticks = await chart.locator('.chart-axis-x text:not([hidden])').allTextContents();
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks.map(Number)).toEqual(ticks.map(Number).toSorted((a, b) => b - a));
    const edges = await chart.evaluate((element) => ({
      left: Number(element.querySelector('clipPath rect')?.getAttribute('x')),
      first: Number(
        /^M([\d.]+)/.exec(element.querySelector('.chart-line')?.getAttribute('d') ?? '')?.[1],
      ),
    }));
    expect(edges.first).toBe(edges.left);
    // The crosshair goes from the picture's left to its right: Home is 300, and right of it 240.
    const status = chart.getByRole('status');
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('Home');
    await expect.poll(() => status.textContent()).toBe('300, Up 0.50, Down 0.50');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => status.textContent()).toBe('240, Up 0.60, Down 0.40');
    await page.keyboard.press('End');
    await expect.poll(() => status.textContent()).toBe('90, Up 0.90, Down 0.10');
    // A point a second later is the segment after the line's, and the last position.
    const line = chart.locator('.chart-series [data-series="up"] .chart-line');
    const before = (await line.getAttribute('d')) ?? '';
    const still = JSON.stringify((await boxes(page, '#countdown')).plot);
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).appendPoints('up', { x: 89, y: 0.95 });
    });
    await expect
      .poll(() => chart.locator('.chart-end-label:not(.chart-measure)').first().textContent())
      .toBe('Up 0.95');
    const after = (await line.getAttribute('d')) ?? '';
    expect(after.startsWith(before)).toBe(true);
    expect(after.length).toBeGreaterThan(before.length);
    expect(JSON.stringify((await boxes(page, '#countdown')).plot)).toBe(still);
    await page.keyboard.press('End');
    await expect.poll(() => status.textContent()).toBe('89, Up 0.95');
    // The pointer finds the nearest position on the axis as it runs.
    const { plot } = await boxes(page, '#countdown');
    await page.mouse.move(plot.left + 1, plot.top + 20);
    await expect.poll(() => status.textContent()).toBe('300, Up 0.50, Down 0.50');
  });

  it('draws the present with now-shape="tint" as a tint over what is still to come, under the series, with no line and no label', async () => {
    const { page } = await countdown({ 'now-shape': 'tint' });
    const chart = page.locator('#countdown');
    expect(await chart.locator('.chart-ahead').isVisible()).toBe(true);
    expect(await chart.locator('.chart-now').isHidden()).toBe(true);
    const { plot } = await boxes(page, '#countdown');
    const tint = await chart.locator('.chart-ahead-tint').boundingBox();
    const edge = await chart.locator('.chart-ahead-edge').boundingBox();
    if (!tint || !edge) {
      throw new Error('the present is not drawn');
    }
    // Ninety seconds left of 300, on an axis that runs to 0 at the right: the
    // last three tenths of the plot are still to come, and the hairline stands
    // where they begin.
    const width = plot.right - plot.left;
    expect(tint.x).toBeCloseTo(plot.left + width * 0.7, 0);
    expect(tint.x + tint.width).toBeCloseTo(plot.right, 0);
    expect(edge.x + edge.width / 2).toBeCloseTo(tint.x, 0);
    // Above the grid and under the series, the references and the marks.
    const order = await chart.evaluate((element) =>
      [...(element.querySelector('svg')?.children ?? [])].map((child) =>
        child.getAttribute('class'),
      ),
    );
    const at = (/** @type {string} */ name) => order.indexOf(name);
    expect(at('chart-ahead')).toBeGreaterThan(at('chart-grid'));
    expect(at('chart-ahead')).toBeLessThan(at('chart-references'));
    expect(at('chart-ahead')).toBeLessThan(at('chart-series'));
    expect(await chart.locator('.chart-ahead').getAttribute('aria-hidden')).toBe('true');
    // The present takes no label in this shape.
    const { onPlot } = await boxes(page, '#countdown');
    expect(onPlot.map((label) => label.text)).not.toContain('Now');
    // As time passes the tint narrows to the end, and outside the axis it is not drawn.
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).now = 30;
    });
    await expect
      .poll(async () => (await chart.locator('.chart-ahead-tint').boundingBox())?.width)
      .toBeCloseTo(width * 0.1, 0);
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).now = 400;
    });
    await expect.poll(() => chart.locator('.chart-ahead').isHidden()).toBe(true);
    // The line is the shape again once the attribute goes.
    await chart.evaluate((element) => {
      element.removeAttribute('now-shape');
      /** @type {LineChart} */ (element).now = 90;
    });
    await expect.poll(() => chart.locator('.chart-now').isVisible()).toBe(true);
    expect(await chart.locator('.chart-ahead').isHidden()).toBe(true);
  });

  it('moves the pulse of the present only while the present is shown', async () => {
    /** The animations running inside a chart's picture. */
    const running = (/** @type {Locator} */ chart) =>
      chart
        .locator('svg.chart')
        .evaluate(
          (picture) =>
            picture
              .getAnimations({ subtree: true })
              .filter((animation) => animation.playState === 'running').length,
        );
    // A tint is the present's shape: its line, its dot and its pulse are hidden, and nothing moves.
    const { page } = await countdown({ 'now-shape': 'tint' });
    const chart = page.locator('#countdown');
    expect(await chart.locator('.chart-now').isHidden()).toBe(true);
    expect(await running(chart)).toBe(0);
    expect(await css(chart.locator('.chart-now-pulse'), 'animation-name')).toBe('none');
    // The line is shown, and its pulse moves.
    await chart.evaluate((element) => element.removeAttribute('now-shape'));
    await expect.poll(() => chart.locator('.chart-now').isVisible()).toBe(true);
    await expect.poll(() => running(chart)).toBe(1);
    // A present outside the axis is not marked, and its pulse is still again.
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).now = 400;
    });
    await expect.poll(() => chart.locator('.chart-now').isHidden()).toBe(true);
    await expect.poll(() => running(chart)).toBe(0);
    // Nor does anything move in the scroller of a view a person moves.
    const moving = await hour();
    expect(await moving.page.locator('#chart .chart-scroller .chart-now').isHidden()).toBe(true);
    expect(await running(moving.page.locator('#chart'))).toBe(0);
  });

  it('carries the emphasis of a range as a data attribute, and draws it in the same place with any', async () => {
    const { page } = await countdown();
    const chart = page.locator('#countdown');
    const zone = chart.locator('[data-range="zone"]');
    expect(await zone.getAttribute('data-emphasis')).toBeNull();
    const plain = await zone.locator('rect').boundingBox();
    await chart.evaluate((element) => {
      const one = /** @type {LineChart} */ (element);
      one.ranges = one.ranges.map((range) => ({ ...range, emphasis: 'strong' }));
    });
    await expect.poll(() => zone.getAttribute('data-emphasis')).toBe('strong');
    expect(await zone.locator('rect').boundingBox()).toEqual(plain);
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).ranges = [
        { id: 'zone', label: 'May act', from: 120, to: 30, low: 0.8, high: 0.97 },
      ];
    });
    await expect.poll(() => zone.getAttribute('data-emphasis')).toBeNull();
  });

  it('draws a mark without its label, and with marks-label names every mark in the table and the CSV', async () => {
    const { page } = await countdown({ 'marks-label': 'Event' });
    const chart = page.locator('#countdown');
    await chart.evaluate((element) => {
      const one = /** @type {LineChart} */ (element);
      one.marks = one.marks.map((mark) =>
        mark.id === 'filled' ? mark : { ...mark, drawLabel: false },
      );
    });
    // Every mark inside the axis keeps its marker; only the one drawn with its label has it.
    await expect
      .poll(() => chart.locator('.chart-mark:not([hidden]) text:not([hidden])').allTextContents())
      .toEqual(['Filled']);
    expect(await chart.locator('.chart-mark:not([hidden]) .chart-marker').count()).toBe(3);
    const records = await chart.evaluate((element) =>
      /** @type {LineChart} */ (element).csv.trim().split('\r\n'),
    );
    // A column of the marks after the series': a mark at a position of the
    // series is in its row, and one at no position of theirs in a row of its
    // own, in the order the axis runs.
    const rounded = (/** @type {string} */ record) =>
      record
        .split(',')
        .map((field) =>
          field === '' || Number.isNaN(Number(field))
            ? field
            : String(Math.round(Number(field) * 100) / 100),
        )
        .join(',');
    expect(records.map(rounded)).toEqual([
      'x,Up,Down,Event',
      '400,,,Late',
      '300,0.5,0.5,',
      '240,0.6,0.4,Seen',
      '180,0.7,0.3,',
      '120,0.8,0.2,Sent',
      '100,,,Filled',
      '90,0.9,0.1,',
    ]);
  });

  it('draws a range with a low and a high as a rectangle, and marks with a shape and a label', async () => {
    const { page } = await countdown();
    const chart = page.locator('#countdown');
    const { plot } = await boxes(page, '#countdown');
    const zone = await chart.locator('[data-range="zone"] rect').boundingBox();
    if (!zone) {
      throw new Error('the range is not drawn');
    }
    // From 120 to 30 of 300 seconds: three tenths of the plot's width,
    // starting six tenths in; from 0.8 to 0.97 of the axis: 17 hundredths of
    // its height, 3 hundredths below its top.
    const width = plot.right - plot.left;
    // The clip is two pixels taller than the plot at either end.
    const height = plot.bottom - plot.top - 4;
    expect(zone.width).toBeCloseTo(width * 0.3, 0);
    expect(zone.x).toBeCloseTo(plot.left + width * 0.6, 0);
    expect(zone.height).toBeCloseTo(height * 0.17, 0);
    expect(zone.y).toBeCloseTo(plot.top + 2 + height * 0.03, 0);
    expect(await chart.locator('.chart-mark:not([hidden]) text').allTextContents()).toEqual([
      'Seen',
      'Sent',
      'Filled',
    ]);
    // A mark outside the axis is not drawn.
    expect(await chart.locator('[data-mark="late"]').isHidden()).toBe(true);
    const outlines = await chart
      .locator('.chart-mark:not([hidden]) .chart-marker')
      .evaluateAll((paths) =>
        paths.map((path) => Math.round(/** @type {SVGPathElement} */ (path).getTotalLength())),
      );
    expect(new Set(outlines).size).toBe(3);
    expect(await chart.locator('.chart-now-label').textContent()).toBe('Now');
  });

  for (const width of [390, 900]) {
    it(`keeps its labels clear of one another, inside the plot and the picture, at ${width} points`, async () => {
      const { page } = await countdown({}, width);
      for (const id of ['#chart', '#countdown']) {
        const { picture, plot, ends, onPlot, ticks } = await boxes(page, id);
        // The series end beside the range's label, the marks and the present moment.
        const labels = [...ends, ...onPlot];
        expect(labels.length).toBeGreaterThan(4);
        for (const [index, one] of labels.entries()) {
          for (const other of labels.slice(index + 1)) {
            expect(apart(one, other), `${one.text} and ${other.text} in ${id}`).toBe(true);
          }
        }
        for (const label of onPlot) {
          expect(label.left, label.text ?? '').toBeGreaterThanOrEqual(plot.left - 0.5);
          expect(label.right, label.text ?? '').toBeLessThanOrEqual(plot.right + 0.5);
          expect(label.top, label.text ?? '').toBeGreaterThanOrEqual(plot.top - 0.5);
          expect(label.bottom, label.text ?? '').toBeLessThanOrEqual(plot.bottom + 0.5);
        }
        // The axis' labels and the end labels stay inside the picture, and the axis' apart.
        for (const label of [...ticks, ...ends]) {
          expect(label.left, label.text ?? '').toBeGreaterThanOrEqual(picture.left - 0.5);
          expect(label.right, label.text ?? '').toBeLessThanOrEqual(picture.right + 0.5);
        }
        expect(ticks.length).toBeGreaterThan(1);
        for (const [index, one] of ticks.entries()) {
          for (const other of ticks.slice(index + 1)) {
            expect(apart(one, other), `${one.text} and ${other.text} in ${id}`).toBe(true);
          }
        }
      }
    });
  }

  it('cuts off a value outside a given domain at the edge, or draws it on the edge with clamp', async () => {
    const { page } = await countdown();
    const chart = page.locator('#countdown');
    const heights = () =>
      chart.evaluate(async (element) => {
        await new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
        const group = element.querySelector('.chart-series [data-series="up"]');
        const d = group?.querySelector('.chart-line')?.getAttribute('d') ?? '';
        const marker = group?.querySelector('.chart-marker');
        // The vertical positions of a step path: its start, and each V.
        const ys = [...d.matchAll(/(?:,|V)(-?[\d.]+)/g)].map((match) => Number(match[1]));
        const box = marker?.getBoundingClientRect();
        const picture = element.querySelector('svg')?.getBoundingClientRect();
        return {
          // The clip starts two pixels above the plot.
          top: Number(element.querySelector('clipPath rect')?.getAttribute('y')) + 2,
          highest: Math.min(...ys),
          marker: box && picture ? (box.top + box.bottom) / 2 - picture.top : Number.NaN,
        };
      });
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).appendPoints('up', { x: 60, y: 1.4 });
    });
    // Cut off: the line goes on above the plot, where the clip hides it.
    const cut = await heights();
    expect(cut.highest).toBeLessThan(cut.top);
    expect(
      await chart.locator('.chart-series [data-series="up"] .chart-line').getAttribute('clip-path'),
    ).toMatch(/^url\(#/);
    // Clamped: the line and its marker stop on the plot's edge, and the value reads as it is.
    await chart.evaluate((element) => element.setAttribute('clamp', ''));
    await expect.poll(async () => (await heights()).highest).toBe(cut.top);
    const clamped = await heights();
    expect(clamped.marker).toBeCloseTo(clamped.top, 0);
    expect(await chart.locator('.chart-end-label:not(.chart-measure)').first().textContent()).toBe(
      'Up 1.40',
    );
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('End');
    await expect.poll(() => chart.getByRole('status').textContent()).toBe('60, Up 1.40');
  });

  it('adjoins a range label that does not fit inside its rectangle on the outside', async () => {
    const { page } = await countdown({}, 390);
    const chart = page.locator('#countdown');
    // A rectangle too low for a line of text, in the middle of the plot.
    await chart.evaluate((element) => {
      const drawn = /** @type {LineChart} */ (element);
      drawn.marks = [];
      drawn.ranges = [{ id: 'thin', label: 'May act', from: 200, to: 150, low: 0.2, high: 0.22 }];
    });
    await expect
      .poll(() => chart.locator('[data-range="thin"] text').textContent())
      .toBe('May act');
    const placed = await chart.evaluate(async (element) => {
      await new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      });
      const rect = element.querySelector('[data-range="thin"] rect')?.getBoundingClientRect();
      const label = element.querySelector('[data-range="thin"] text')?.getBoundingClientRect();
      if (!rect || !label) {
        throw new Error('the range is not drawn');
      }
      return {
        rectTop: rect.top,
        rectLeft: rect.left,
        rectRight: rect.right,
        labelBottom: label.bottom,
        labelLeft: label.left,
        labelRight: label.right,
      };
    });
    // Above the rectangle's top edge, and starting or ending with it.
    expect(placed.labelBottom).toBeLessThanOrEqual(placed.rectTop + 3);
    expect(placed.rectTop - placed.labelBottom).toBeLessThan(8);
    expect(
      Math.min(
        Math.abs(placed.labelLeft - placed.rectLeft),
        Math.abs(placed.labelRight - placed.rectRight),
      ),
    ).toBeLessThan(2);
  });

  it('names each series in its legend beside a picture of its line', async () => {
    const { page } = await draw();
    const legend = page.locator('#chart .chart-legend');
    expect(await legend.locator('li').allTextContents()).toEqual(['Index', 'Ask up', 'Ask down']);
    expect(await legend.locator('svg').first().getAttribute('aria-hidden')).toBe('true');
    const swatches = await legend.locator('li').evaluateAll((items) =>
      items.map((item) => {
        const line = /** @type {Element} */ (item.querySelector('.chart-line'));
        const marker = /** @type {SVGPathElement} */ (item.querySelector('.chart-marker'));
        return {
          stroke: getComputedStyle(line).stroke,
          dash: getComputedStyle(line).strokeDasharray,
          outline: Math.round(marker.getTotalLength()),
        };
      }),
    );
    // As the lines themselves: three colors, three dashes, three shapes.
    const lines = await page
      .locator('#chart .chart-series .chart-line')
      .evaluateAll((paths) => paths.map((path) => getComputedStyle(path).stroke));
    expect(swatches.map((swatch) => swatch.stroke)).toEqual(lines);
    expect(new Set(swatches.map((swatch) => swatch.dash)).size).toBe(3);
    expect(new Set(swatches.map((swatch) => swatch.outline)).size).toBe(3);
    // A series that leaves the chart leaves the legend.
    await page.locator('#chart').evaluate((element) => {
      const chart = /** @type {LineChart} */ (element);
      chart.series = chart.series.slice(0, 2);
    });
    await expect.poll(() => legend.locator('li').allTextContents()).toEqual(['Index', 'Ask up']);
  });

  it('marks a position on the axis itself, with its label', async () => {
    const { page } = await countdown();
    const chart = page.locator('#countdown');
    expect(await chart.locator('[data-axis-mark="gap"] text').textContent()).toBe('Gap');
    expect(await chart.locator('[data-axis-mark="before"]').isHidden()).toBe(true);
    const placed = await chart.evaluate((element) => {
      const clip = element.querySelector('clipPath rect');
      const number = (/** @type {string} */ name) => Number(clip?.getAttribute(name));
      const marker = element.querySelector('[data-axis-mark="gap"] .chart-marker');
      const picture = element.querySelector('svg')?.getBoundingClientRect();
      const box = marker?.getBoundingClientRect();
      if (!picture || !box) {
        throw new Error('the mark is not drawn');
      }
      return {
        left: number('x'),
        width: number('width'),
        // The clip ends two pixels below the plot.
        bottom: number('y') + number('height') - 2,
        middle: (box.left + box.right) / 2 - picture.left,
        foot: box.bottom - picture.top,
      };
    });
    // 200 of 300 seconds left, counted down from the left: a third of the way across.
    expect(placed.middle).toBeCloseTo(placed.left + placed.width / 3, 0);
    // It stands on the axis.
    expect(placed.foot).toBeCloseTo(placed.bottom, 0);
  });

  it('keeps its axis inside a limit, whatever the values', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const top = async () => Number(await chart.locator('.chart-axis-y text').last().textContent());
    await chart.evaluate((element, start) => {
      const drawn = /** @type {LineChart} */ (element);
      drawn.references = [];
      drawn.series = [
        {
          id: 'spiky',
          label: 'Spiky',
          points: [3, 5, 4000, 6, 4].map((y, i) => ({ x: start + i * 60_000, y })),
        },
      ];
    }, START);
    await expect.poll(top).toBeGreaterThanOrEqual(4000);
    await chart.evaluate((element) => {
      const drawn = /** @type {LineChart} */ (element);
      drawn.limitY = [0, 10];
      drawn.setAttribute('clamp', '');
    });
    await expect.poll(top).toBe(10);
    // The far value is drawn on the plot's top edge, and still reads as it is.
    const edge = await chart.evaluate(async (element) => {
      await new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      });
      const d =
        element
          .querySelector('.chart-series [data-series="spiky"] .chart-line')
          ?.getAttribute('d') ?? '';
      const ys = [...d.matchAll(/,(-?[\d.]+)/g)].map((match) => Number(match[1]));
      return {
        highest: Math.min(...ys),
        top: Number(element.querySelector('clipPath rect')?.getAttribute('y')) + 2,
      };
    });
    expect(edge.highest).toBe(edge.top);
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => chart.getByRole('status').textContent()).toMatch(/Spiky 4000\.0$/);
  });

  it('keeps its table current when it is hidden some other way than by a disclosure', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    // The disclosure is open and the table itself is hidden: no event will say when it is shown.
    await chart.evaluate((element) => {
      element.querySelector('details')?.setAttribute('open', '');
      element.querySelector('table')?.setAttribute('hidden', '');
    });
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).appendPoints('index', { x: start + 300_000, y: 110 });
    }, START);
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(11);
    expect(await chart.locator('table').isHidden()).toBe(true);
    // Closed again, it is left as it is until it opens.
    await chart.evaluate((element, start) => {
      element.querySelector('details')?.removeAttribute('open');
      /** @type {LineChart} */ (element).appendPoints('index', { x: start + 330_000, y: 111 });
    }, START);
    await expect
      .poll(() =>
        chart.locator('.chart-series .chart-end-label:not(.chart-measure)').first().textContent(),
      )
      .toBe('Index 111.0');
    expect(await chart.locator('tbody tr').count()).toBe(11);
    await chart.evaluate((element) => element.querySelector('details')?.setAttribute('open', ''));
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(12);
  });

  it('draws a long series with a few points a pixel column', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await chart.evaluate((element, start) => {
      const points = Array.from({ length: 100_000 }, (_, i) => ({
        x: start + i * 3,
        y: i === 50_000 ? 500 : 100 + (i % 7),
      }));
      /** @type {LineChart} */ (element).series = [{ id: 'long', label: 'Long', points }];
    }, START);
    const line = chart.locator('.chart-series [data-series="long"] .chart-line');
    await expect.poll(() => line.getAttribute('d')).toMatch(/^M/);
    const drawn = await line.evaluate(
      (path) => (path.getAttribute('d') ?? '').split(/[ML]/).length - 1,
    );
    const width = await chart
      .locator('svg.chart')
      .evaluate((picture) => picture.getBoundingClientRect().width);
    expect(drawn).toBeLessThanOrEqual(width * 4);
    expect(drawn).toBeGreaterThan(width);
    // The spike is on the axis: the vertical domain reaches it, and ends on a tick.
    const top = await chart.locator('.chart-axis-y text').last().textContent();
    expect(Number(top)).toBeGreaterThanOrEqual(500);
  });

  it('keeps the dashes and the shapes under forced colors, and stills the pulse under reduced motion', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const pulse = chart.locator('.chart-now-pulse');
    expect(await css(pulse, 'animation-name')).toBe('chart-now-pulse');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => css(pulse, 'animation-name')).toBe('none');
    await page.emulateMedia({ forcedColors: 'active' });
    await expect
      .poll(() =>
        chart
          .locator('.chart-line')
          .evaluateAll((paths) => new Set(paths.map((path) => getComputedStyle(path).stroke)).size),
      )
      .toBe(1);
    const dashes = await chart
      .locator('.chart-line')
      .evaluateAll((paths) => paths.map((path) => getComputedStyle(path).strokeDasharray));
    expect(new Set(dashes).size).toBe(3);
  });

  it('draws a series in the color a page gives its place, and in the text’s color under forced colors', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    const line = chart.locator('.chart-line').first();
    await chart.evaluate((element) => {
      /** @type {HTMLElement} */ (element).style.setProperty('--chart-series-1', 'rgb(1, 2, 3)');
    });
    expect(await css(line, 'stroke')).toBe('rgb(1, 2, 3)');
    await page.emulateMedia({ forcedColors: 'active' });
    const text = await page.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.forcedColorAdjust = 'none';
      probe.style.color = 'CanvasText';
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    await expect.poll(() => css(line, 'stroke')).toBe(text);
  });

  it('draws heavier lines under increased contrast', async () => {
    const { page } = await draw();
    const line = page.locator('#chart .chart-series [data-series="index"] .chart-line');
    expect(await css(line, 'stroke-width')).toBe('2px');
    await page.emulateMedia({ contrast: 'more' });
    await expect.poll(() => css(line, 'stroke-width')).toBe('3px');
  });

  it('leaves the tint of what is still to come as a quiet fill, and as the canvas under forced colors', async () => {
    const { page } = await countdown({ 'now-shape': 'tint' });
    const tint = page.locator('#countdown .chart-ahead-tint');
    const edge = page.locator('#countdown .chart-ahead-edge');
    expect(await css(tint, 'fill')).not.toBe('none');
    expect(await css(edge, 'stroke-width')).toBe('1px');
    await page.emulateMedia({ forcedColors: 'active' });
    await expect.poll(() => css(tint, 'fill')).toBe('none');
    expect(await css(edge, 'stroke')).not.toBe('none');
  });
});

describe('a line chart whose view a person moves', () => {
  it('holds its picture in a scroller while it has an extent, and nothing moves for it', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    expect(await chart.locator(':scope > svg.chart').count()).toBe(1);
    const before = await chart.locator('svg.chart').boundingBox();
    await chart.locator('svg.chart').focus();
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).extentX = [start - 600_000, start + 300_000];
    }, START);
    await expect.poll(() => chart.locator(':scope > .chart-scroller > svg.chart').count()).toBe(1);
    await settle(page);
    expect(await chart.locator('svg.chart').boundingBox()).toEqual(before);
    // The picture kept the focus, and its ring is the scroller's, which would cut its own off.
    expect(await chart.locator('svg.chart').evaluate((picture) => picture.matches(':focus'))).toBe(
      true,
    );
    await page.keyboard.press('ArrowLeft');
    expect(await css(chart.locator('.chart-scroller'), 'outline-style')).toBe('solid');
    expect(await css(chart.locator('svg.chart'), 'outline-style')).toBe('none');
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).extentX = null;
    });
    await expect.poll(() => chart.locator(':scope > svg.chart').count()).toBe(1);
    expect(await chart.locator('.chart-scroller').count()).toBe(0);
    await settle(page);
    expect(await chart.locator('svg.chart').boundingBox()).toEqual(before);
  });

  it('draws what is in view, cut at the plot’s edges, and holds all the data in its table and its CSV', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    const line = chart.locator('.chart-series [data-series="index"] .chart-line');
    const marker = chart.locator('.chart-series [data-series="index"] .chart-marker');
    const points = () => line.evaluate((path) => (path.getAttribute('d') ?? '').split('L').length);
    // Four minutes of points a second, and no more than two beyond the view's start.
    expect(await points()).toBe(243);
    expect(await marker.isVisible()).toBe(true);
    await chart.evaluate((element, start) => {
      const host = /** @type {LineChart} */ (element);
      host.ranges = [{ id: 'spell', label: 'Spell', from: start + 590_000, to: start + 700_000 }];
      host.marks = [
        { id: 'in', label: 'In', x: start + 700_000, y: 100 },
        { id: 'out', label: 'Out', x: start + 100_000, y: 100 },
      ];
      host.domainX = [start + 600_000, start + 900_000];
    }, START);
    await expect.poll(points).toBe(305);
    // The line's end, the present and what is still to come are outside the view.
    expect(await marker.isHidden()).toBe(true);
    expect(await chart.locator('.chart-ahead').isHidden()).toBe(true);
    expect(await chart.locator('[data-mark="in"]').isVisible()).toBe(true);
    expect(await chart.locator('[data-mark="out"]').isHidden()).toBe(true);
    const clip = chart.locator('clipPath rect');
    const range = chart.locator('[data-range="spell"] rect');
    expect(await range.getAttribute('x')).toBe(Number(await clip.getAttribute('x')).toFixed(1));
    await chart.locator('summary').click();
    await expect.poll(() => chart.locator('tbody tr').count()).toBe(3601);
    const { text } = await downloaded(page, chart.getByRole('link', { name: 'Download as CSV' }));
    expect(text.split('\r\n')).toHaveLength(3603);
  });

  it('moves its view as a wheel scrolls the picture sideways, and tells the page', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    const start = await standing(chart);
    expect(start.view).toEqual([HOUR + AHEAD - VIEW, HOUR + AHEAD]);
    expect(start.left).toBe(start.length);
    expect(start.moves).toBe(0);
    const picture = await chart.locator('svg.chart').boundingBox();
    const at = await middle(chart);
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(-200, 0);
    await expect.poll(async () => (await standing(chart)).left).toBe(start.length - 200);
    const moved = await standing(chart);
    // The picture moved 200 pixels of the plot's width, which is five minutes,
    // to within the pixel a scroller's position is counted in.
    const pixel = VIEW / moved.plot;
    expect(Math.abs(moved.view[0] - (start.view[0] - 200 * pixel))).toBeLessThan(pixel);
    expect(moved.view[1] - moved.view[0]).toBeCloseTo(VIEW, 6);
    expect(moved.moves).toBeGreaterThan(0);
    expect(moved.move).toEqual({ domainX: moved.view, atStart: false, atEnd: false });
    // The picture is where it was: only what it shows moved.
    expect(await chart.locator('svg.chart').boundingBox()).toEqual(picture);
    // Back at its end the view is the extent's end exactly, and the page is told so.
    await page.mouse.wheel(100_000, 0);
    await expect.poll(async () => (await standing(chart)).move?.atEnd).toBe(true);
    expect((await standing(chart)).view).toEqual(start.view);
    await page.mouse.wheel(-100_000, 0);
    await expect.poll(async () => (await standing(chart)).move?.atStart).toBe(true);
    expect((await standing(chart)).view).toEqual([0, VIEW]);
    // A wheel turned up or down is the page's.
    await page.evaluate(() => {
      document.body.style.minBlockSize = '300vh';
    });
    await page.mouse.wheel(0, 200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
    expect((await standing(chart)).view).toEqual([0, VIEW]);
  });

  it('moves its view under a finger dragged sideways, and leaves a swipe up or down to the page', async () => {
    const { page } = await hour({ ...phone, locale: 'en-US' });
    const chart = page.locator('#chart');
    await page.evaluate(() => {
      document.body.style.minBlockSize = '300vh';
    });
    const start = await standing(chart);
    const at = await middle(chart);
    // A finger dragged to the right draws what came before into view.
    const sideways = await swipe(page, at, { x: 120, y: 0 });
    await sideways.release();
    await expect.poll(async () => (await standing(chart)).move?.atEnd).toBe(false);
    const moved = await standing(chart);
    expect(moved.view[0]).toBeLessThan(start.view[0] - (60 * VIEW) / moved.plot);
    expect(moved.view[0]).toBeGreaterThan(start.view[0] - (121 * VIEW) / moved.plot);
    expect(moved.move?.domainX).toEqual(moved.view);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const upward = await swipe(page, at, { x: 0, y: -120 });
    await upward.release();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(60);
    expect((await standing(chart)).view).toEqual(moved.view);
    // The page is no wider for what the scroller holds.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });

  it('puts the crosshair where a finger taps, and keeps it at its position as the view moves away', async () => {
    const { page } = await hour({ ...phone, locale: 'en-US' });
    const chart = page.locator('#chart');
    const status = chart.getByRole('status');
    const crosshair = chart.locator('.chart-crosshair');
    const at = await middle(chart);
    // As in a browser where a tap gives the picture no focus, which would keep the crosshair too.
    await chart.locator('svg.chart').evaluate((picture) => {
      picture.addEventListener('mousedown', (event) => event.preventDefault());
    });
    await page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => crosshair.isVisible()).toBe(true);
    expect(await chart.locator('svg.chart').evaluate((picture) => picture.matches(':focus'))).toBe(
      false,
    );
    const read = await status.textContent();
    expect(read).toMatch(/^May 1, 2026, 12:5\d:\d\d PM, Index \d+\.\d$/);
    // A drag moves the view and not the crosshair, which stays on its position.
    const short = await swipe(page, at, { x: 60, y: 0 });
    await short.release();
    await expect.poll(async () => (await standing(chart)).moves).toBeGreaterThan(0);
    expect(await status.textContent()).toBe(read);
    expect(await crosshair.isVisible()).toBe(true);
    const line = chart.locator('.chart-crosshair-line');
    expect(Number(await line.getAttribute('x1'))).toBeGreaterThan(at.x);
    // Out of view it is not drawn, and it is still where it was.
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).domainX = [start, start + 300_000];
    }, START);
    await expect.poll(() => crosshair.isHidden()).toBe(true);
    expect(await status.textContent()).toBe(read);
  });

  it('brings the crosshair into view from the keyboard, and takes the view to its ends with the first and the last position', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    const status = chart.getByRole('status');
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('Home');
    await expect.poll(() => status.textContent()).toBe('May 1, 2026, 12:00:00 PM, Index 105.0');
    const first = await standing(chart);
    expect(first.view).toEqual([0, VIEW]);
    expect(first.move).toEqual({ domainX: [0, VIEW], atStart: true, atEnd: false });
    expect(first.left).toBe(0);
    expect(await chart.locator('.chart-crosshair').isVisible()).toBe(true);
    // A tenth of the positions on, six minutes: the view moves the least that shows it.
    await page.keyboard.press('PageUp');
    await expect.poll(() => status.textContent()).toMatch(/^May 1, 2026, 12:06:00 PM/);
    const tenth = await standing(chart);
    expect(tenth.view).toEqual([360_000 - VIEW, 360_000]);
    expect(tenth.moves).toBe(first.moves + 1);
    // A position inside the view moves nothing.
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => status.textContent()).toMatch(/^May 1, 2026, 12:05:59 PM/);
    expect((await standing(chart)).moves).toBe(tenth.moves);
    // The last position is seen from the view's end, where the minute still to come is.
    await page.keyboard.press('End');
    await expect.poll(() => status.textContent()).toMatch(/^May 1, 2026, 1:00:00 PM/);
    const last = await standing(chart);
    expect(last.view).toEqual([HOUR + AHEAD - VIEW, HOUR + AHEAD]);
    expect(last.move?.atEnd).toBe(true);
    expect(last.left).toBe(last.length);
  });

  it('first puts a crosshair that is away at the last position in view, where the view stays', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).domainX = [start + 1_800_000, start + 2_100_000];
    }, START);
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('ArrowLeft');
    await expect
      .poll(() => chart.getByRole('status').textContent())
      .toMatch(/^May 1, 2026, 12:35:00 PM/);
    const there = await standing(chart);
    expect(there.view).toEqual([1_800_000, 2_100_000]);
    expect(there.moves).toBe(0);
    expect(await chart.locator('.chart-crosshair').isVisible()).toBe(true);
  });

  it('puts its scroller where the view is once the chart is back in the document', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    const before = await standing(chart);
    await chart.evaluate((element) => {
      const parent = element.parentElement;
      const next = element.nextSibling;
      element.remove();
      parent?.insertBefore(element, next);
    });
    await expect.poll(async () => (await standing(chart)).left).toBe(before.left);
    const back = await standing(chart);
    expect(back.view).toEqual(before.view);
    expect(back.moves).toBe(0);
  });

  it('leaves the view where the page puts it, told to no one, and follows the page at its end', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    const edge = chart.locator('.chart-ahead-edge');
    const present = await edge.getAttribute('x1');
    // The page moves the hour on a second at a time, and its view with it.
    for (let second = 1; second <= 5; second++) {
      await chart.evaluate(
        (element, { start, hour, view, ahead, second }) => {
          const host = /** @type {LineChart} */ (element);
          const now = start + hour + second * 1000;
          host.appendPoints('index', { x: now, y: 105 });
          host.now = now;
          host.extentX = [now - hour, now + ahead];
          host.domainX = [now + ahead - view, now + ahead];
        },
        { start: START, hour: HOUR, view: VIEW, ahead: AHEAD, second },
      );
    }
    const followed = await standing(chart);
    expect(followed.view).toEqual([HOUR + AHEAD - VIEW + 5000, HOUR + AHEAD + 5000]);
    expect(followed.left).toBe(followed.length);
    expect(followed.moves).toBe(0);
    // The present is where it was, and the line has moved under it.
    expect(await edge.getAttribute('x1')).toBe(present);
    // Put elsewhere by the page, the view is there, and the scroller with it.
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).domainX = [start + 1_800_000, start + 2_100_000];
    }, START);
    const put = await standing(chart);
    expect(put.view).toEqual([1_800_000, 2_100_000]);
    expect(put.moves).toBe(0);
    expect(put.left).toBeCloseTo(((1_800_000 - 5000) * put.plot) / VIEW, 0);
  });

  it('leaves a view a person took away where it is, as points are appended and the extent moves on', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    const line = chart.locator('.chart-series [data-series="index"] .chart-line');
    const at = await middle(chart);
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(-400, 0);
    await expect
      .poll(async () => {
        const now = await standing(chart);
        return now.length - now.left;
      })
      .toBe(400);
    const away = await standing(chart);
    expect(away.move?.atEnd).toBe(false);
    const drawn = await line.getAttribute('d');
    // A minute passes: a point a second, and the hour the page holds moves on.
    await chart.evaluate(
      (element, { start, hour, ahead }) => {
        const host = /** @type {LineChart} */ (element);
        for (let second = 1; second <= 60; second++) {
          host.appendPoints('index', { x: start + hour + second * 1000, y: 105 });
        }
        const now = start + hour + 60_000;
        host.now = now;
        host.extentX = [now - hour, now + ahead];
      },
      { start: START, hour: HOUR, ahead: AHEAD },
    );
    const later = await standing(chart);
    expect(later.view).toEqual(away.view);
    expect(later.moves).toBe(away.moves);
    expect(await line.getAttribute('d')).toBe(drawn);
    // The scroller is where the view now is in the hour: a minute nearer its start, as far from its end again.
    expect(later.length).toBe(away.length);
    expect(later.left).toBeCloseTo(away.left - (60_000 * later.plot) / VIEW, 0);
    // From there a person reaches the end the extent now has.
    await page.mouse.wheel(100_000, 0);
    await expect.poll(async () => (await standing(chart)).move?.atEnd).toBe(true);
    expect((await standing(chart)).view).toEqual([
      HOUR + AHEAD - VIEW + 60_000,
      HOUR + AHEAD + 60_000,
    ]);
  });

  it('leaves its scroller under a finger where the finger holds it, as the extent moves on', async () => {
    const { page } = await hour({ ...phone, locale: 'en-US' });
    const chart = page.locator('#chart');
    const at = await middle(chart);
    const held = await swipe(page, at, { x: 100, y: 0 });
    const away = await standing(chart);
    expect(away.moves).toBeGreaterThan(0);
    await chart.evaluate(
      (element, { start, hour, ahead }) => {
        const now = start + hour + 60_000;
        /** @type {LineChart} */ (element).extentX = [now - hour, now + ahead];
      },
      { start: START, hour: HOUR, ahead: AHEAD },
    );
    // Under the finger nothing is put anywhere: the scroller only grows to the end there now is.
    const during = await standing(chart);
    expect(during.view).toEqual(away.view);
    expect(during.left).toBe(away.left);
    const minute = (60_000 * during.plot) / VIEW;
    expect(Math.abs(during.length - (away.length + minute))).toBeLessThanOrEqual(1);
    await held.release();
    // Let go, it is put where the view is in the hour as it now is.
    await expect.poll(async () => (await standing(chart)).left).toBeCloseTo(away.left - minute, 0);
    const after = await standing(chart);
    expect(after.view).toEqual(away.view);
    expect(after.length).toBe(away.length);
    expect(after.moves).toBe(away.moves);
  });

  it('tells nothing more of a move the page took its view from, and hears a finger put on it again', async () => {
    const { page } = await hour({ ...phone, locale: 'en-US' });
    const chart = page.locator('#chart');
    const at = await middle(chart);
    const start = await standing(chart);
    const held = await swipe(page, at, { x: 100, y: 0 });
    const away = await standing(chart);
    expect(away.move?.atEnd).toBe(false);
    // The page puts the view back at the end while the finger's move is under way.
    await chart.evaluate(
      async (element, [from, to]) => {
        /** @type {LineChart} */ (element).domainX = [from, to];
        await new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
      },
      /** @type {[number, number]} */ ([start.view[0] + START, start.view[1] + START]),
    );
    // What is left of the move, as what carries on after a swipe is, moves no view and is told to no one.
    await held.on(1.6);
    const during = await standing(chart);
    expect(during.view).toEqual(start.view);
    expect(during.moves).toBe(away.moves);
    await held.release();
    // At rest the scroller is where the view is, at its end.
    await expect.poll(async () => (await standing(chart)).left).toBe(start.left);
    expect((await standing(chart)).view).toEqual(start.view);
    // A finger put on it again moves the view as before.
    const again = await swipe(page, at, { x: 100, y: 0 });
    await again.release();
    await expect.poll(async () => (await standing(chart)).moves).toBeGreaterThan(away.moves);
    expect((await standing(chart)).move?.atEnd).toBe(false);
  });

  it('counts its scroller from the left where the page’s text runs from the right', async () => {
    const { page } = await hour();
    const chart = page.locator('#chart');
    await page.evaluate(() => {
      document.documentElement.dir = 'rtl';
    });
    await settle(page);
    await chart.evaluate((element, start) => {
      /** @type {LineChart} */ (element).domainX = [start + 3_300_000, start + 3_600_000];
    }, START);
    const put = await standing(chart);
    // A minute from the end, which is where a scroller of text from the right starts.
    expect(put.left).toBeCloseTo((-60_000 * put.plot) / VIEW, 0);
    const picture = await chart.locator('svg.chart').boundingBox();
    const scroller = await chart.locator('.chart-scroller').boundingBox();
    expect(picture?.x).toBe(scroller?.x);
    const at = await middle(chart);
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(-100, 0);
    await expect.poll(async () => (await standing(chart)).moves).toBeGreaterThan(0);
    const moved = await standing(chart);
    const pixel = VIEW / moved.plot;
    expect(Math.abs(moved.view[0] - (3_300_000 - 100 * pixel))).toBeLessThan(pixel);
    await page.mouse.wheel(100_000, 0);
    await expect.poll(async () => (await standing(chart)).move?.atEnd).toBe(true);
    expect((await standing(chart)).left).toBe(0);
  });

  it('passes the accessibility checker in the light and the dark appearance', async () => {
    const { page } = await hour();
    expect(await violations(page, { part: true })).toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await violations(page, { part: true })).toEqual([]);
  });
});

describe('a spark line', () => {
  it('keeps its box, empty or drawn', async () => {
    const { page } = await draw();
    const spark = page.locator('#spark');
    const box = () =>
      spark.evaluate(async (element) => {
        await new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
        const rect = element.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height].join();
      });
    const drawn = await box();
    await spark.evaluate((element) => {
      /** @type {SparkLine} */ (element).points = [];
    });
    await expect.poll(() => spark.locator('.chart-line').getAttribute('d')).toBe('');
    expect(await box()).toBe(drawn);
    await spark.evaluate((element) => {
      /** @type {SparkLine} */ (element).appendPoints({ x: 0, y: 1 }, { x: 1, y: 1000 });
    });
    await expect.poll(() => spark.locator('.chart-line').getAttribute('d')).toMatch(/^M/);
    expect(await box()).toBe(drawn);
  });

  it('writes a changed label into the text its title holds', async () => {
    const { page } = await draw();
    const spark = page.locator('#spark');
    const written = await spark.evaluate(async (element) => {
      const title = /** @type {Element} */ (element.querySelector('title'));
      const node = title.firstChild;
      const observer = new MutationObserver(() => {});
      observer.observe(title, { childList: true });
      element.setAttribute('label', 'Rising still');
      await new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      });
      return {
        lists: observer.takeRecords().length,
        same: title.firstChild === node,
        text: title.textContent,
      };
    });
    expect(written).toEqual({ lists: 0, same: true, text: 'Rising still' });
  });

  it('draws a line across at its reference, and has room for it', async () => {
    const { page } = await draw();
    const spark = page.locator('#spark');
    expect(await spark.locator('.chart-zero').getAttribute('hidden')).toBe('');
    await spark.evaluate((element) => element.setAttribute('reference', '0'));
    await expect.poll(() => spark.locator('.chart-zero').getAttribute('hidden')).toBeNull();
    const heights = await spark.evaluate((element) => {
      const d = element.querySelector('.chart-line')?.getAttribute('d') ?? '';
      const ys = [...d.matchAll(/,(-?[\d.]+)/g)].map((match) => Number(match[1]));
      return {
        zero: Number(element.querySelector('.chart-zero')?.getAttribute('y1')),
        lowest: Math.max(...ys),
        highest: Math.min(...ys),
      };
    });
    // The values run from 3 to 9: the lowest is a third of the way up from zero to the highest.
    expect(heights.zero).toBeGreaterThan(heights.lowest);
    expect(heights.zero - heights.lowest).toBeCloseTo((heights.zero - heights.highest) / 3, 0);
  });

  it('draws its values and is named for a person who cannot see it', async () => {
    const { page } = await draw();
    const spark = page.locator('#spark');
    expect(await spark.getByRole('img', { name: 'Rising from 3 to 9' }).isVisible()).toBe(true);
    expect(await spark.locator('.chart-line').getAttribute('d')).toMatch(/^M[\d.,]+(L[\d.,]+){5}$/);
    await spark.evaluate((element) => {
      /** @type {SparkLine} */ (element).appendPoints({ x: 6, y: 12 });
    });
    await expect
      .poll(() => spark.locator('.chart-line').getAttribute('d'))
      .toMatch(/^M[\d.,]+(L[\d.,]+){6}$/);
    // Without a name it is decoration.
    await spark.evaluate((element) => element.removeAttribute('label'));
    await expect.poll(() => spark.locator('svg.chart').getAttribute('aria-hidden')).toBe('true');
  });
  it('breaks its line and its area at a gap', async () => {
    const { page } = await draw();
    // A value that is no number is a gap.
    await page.evaluate(() => {
      const element = document.createElement('spark-line');
      element.id = 'broken';
      element.setAttribute('values', '3 5 - 8 6 9');
      element.setAttribute('area', '');
      document.querySelector('#spark')?.after(element);
    });
    const spark = page.locator('#broken');
    const broken = /^M[\d.,]+L[\d.,]+M[\d.,]+(L[\d.,]+){2}$/;
    await expect.poll(() => spark.locator('.chart-line').getAttribute('d')).toMatch(broken);
    expect((await spark.locator('.chart-area').getAttribute('d'))?.match(/Z/g)).toHaveLength(2);
    // And a point whose value is null, where the points are given; the dot is at the last value.
    await spark.evaluate((element) => {
      /** @type {SparkLine} */ (element).points = [3, 5, null, 8, 6, 9, null].map((y, x) => ({
        x,
        y,
      }));
    });
    await settle(page);
    expect(await spark.locator('.chart-line').getAttribute('d')).toMatch(broken);
    const end = await spark.evaluate((element) => {
      const d = element.querySelector('.chart-line')?.getAttribute('d') ?? '';
      const last = [...d.matchAll(/L(-?[\d.]+),(-?[\d.]+)/g)].at(-1);
      const dot = element.querySelector('.chart-marker');
      return {
        line: [Number(last?.[1]), Number(last?.[2])],
        dot: [Number(dot?.getAttribute('cx')), Number(dot?.getAttribute('cy'))],
      };
    });
    expect(end.dot).toEqual(end.line);
  });
});

describe('a category chart', () => {
  it('draws a bar from zero for each value, with a whisker over its interval', async () => {
    const { page } = await buckets();
    const chart = page.locator('#buckets');
    expect(await chart.getByRole('img', { name: 'Edge by price' }).isVisible()).toBe(true);
    expect(await chart.locator('.chart-axis-x text').allTextContents()).toEqual([
      '80–85',
      '85–90',
      '90–95',
      '95–97',
    ]);
    // Three values and one bucket with none.
    expect(await chart.locator('.chart-value:not([hidden]) .chart-bar').count()).toBe(3);
    const drawn = await chart.evaluate((element) => {
      const number = (/** @type {Element | null} */ target, /** @type {string} */ name) =>
        Number(target?.getAttribute(name));
      const zero = number(element.querySelector('.chart-zero'), 'y1');
      const clip = element.querySelector('clipPath rect');
      const values = [...element.querySelectorAll('.chart-value:not([hidden])')].map((value) => {
        const bar = value.querySelector('.chart-bar');
        const whisker = value.querySelector('.chart-whisker')?.getAttribute('d') ?? '';
        const [, low, high] = /^M[\d.]+,([\d.]+)V([\d.]+)/.exec(whisker) ?? [];
        return {
          top: number(bar, 'y'),
          bottom: number(bar, 'y') + number(bar, 'height'),
          middle: number(bar, 'x') + number(bar, 'width') / 2,
          whiskerLow: Number(low),
          whiskerHigh: Number(high),
          caps: whisker.split('H').length - 1,
        };
      });
      return { zero, values, left: number(clip, 'x'), width: number(clip, 'width') };
    });
    const [first, second, third] = drawn.values;
    if (!first || !second || !third) {
      throw new Error('the values are not drawn');
    }
    // A gain's bar stands on the zero line and a loss's hangs from it.
    expect(first.bottom).toBeCloseTo(drawn.zero, 0);
    expect(first.top).toBeLessThan(drawn.zero);
    expect(second.top).toBeCloseTo(drawn.zero, 0);
    expect(second.bottom).toBeGreaterThan(drawn.zero);
    // 4 is twice as far from zero as 2.
    expect(drawn.zero - third.top).toBeCloseTo((drawn.zero - first.top) * 2, 0);
    // Each bar is in the middle of its quarter of the plot.
    expect(first.middle).toBeCloseTo(drawn.left + drawn.width / 8, 0);
    expect(third.middle).toBeCloseTo(drawn.left + (drawn.width * 5) / 8, 0);
    // The whisker runs from the low to the high, around the bar's end, with a cap at each.
    expect(first.whiskerLow).toBeGreaterThan(first.top);
    expect(first.whiskerHigh).toBeLessThan(first.top);
    expect(first.caps).toBe(2);
    // From 0.5 to 3.5 is three quarters of the way from zero to 4.
    expect(first.whiskerLow - first.whiskerHigh).toBeCloseTo((drawn.zero - third.top) * 0.75, 0);
    expect(await chart.locator('.chart-zero').getAttribute('hidden')).toBeNull();
    expect(await chart.locator('[data-reference="cost"] text').textContent()).toBe('Cost');
  });

  it('draws a value as a marker with the point shape, and two series side by side, told apart', async () => {
    const { page } = await buckets({ shape: 'point', two: true });
    const chart = page.locator('#buckets');
    expect(
      await chart.locator('.chart-value:not([hidden]) .chart-marker:not([hidden])').count(),
    ).toBe(7);
    expect(await chart.locator('.chart-value:not([hidden]) .chart-bar:not([hidden])').count()).toBe(
      0,
    );
    const markers = await chart.locator('.chart-series > g').evaluateAll((groups) =>
      groups.map((group) => {
        const marker = /** @type {SVGPathElement} */ (
          group.querySelector('.chart-value:not([hidden]) .chart-marker')
        );
        const box = marker.getBoundingClientRect();
        return {
          outline: Math.round(marker.getTotalLength()),
          fill: getComputedStyle(marker).fill,
          middle: (box.left + box.right) / 2,
        };
      }),
    );
    const [evidence, backtest] = markers;
    if (!evidence || !backtest) {
      throw new Error('two series are not drawn');
    }
    expect(evidence.outline).not.toBe(backtest.outline);
    expect(evidence.fill).not.toBe(backtest.fill);
    expect(evidence.middle).toBeLessThan(backtest.middle);
    // As bars, the second series is hatched and the first is solid.
    await chart.evaluate((element) => element.removeAttribute('shape'));
    await expect
      .poll(() => chart.locator('.chart-value:not([hidden]) .chart-bar:not([hidden])').count())
      .toBe(7);
    const fills = await chart.locator('.chart-series > g').evaluateAll((groups) =>
      groups.map((group) => {
        const bar = group.querySelector('.chart-value:not([hidden]) .chart-bar');
        return bar ? getComputedStyle(bar).fill : '';
      }),
    );
    expect(fills[0]).toMatch(/^rgb/);
    expect(fills[1]).toMatch(/^url\(/);
  });

  it('has the crosshair, the table and the CSV', async () => {
    const { page } = await buckets({ two: true });
    const chart = page.locator('#buckets');
    const status = chart.getByRole('status');
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('Home');
    await expect
      .poll(() => status.textContent())
      .toBe('80–85, Evidence 2.0 [0.5, 3.5], Backtest 1.0');
    expect(await chart.locator('.chart-crosshair-band').isVisible()).toBe(true);
    await page.keyboard.press('End');
    // The last bucket has no evidence.
    await expect.poll(() => status.textContent()).toBe('95–97, Backtest -2.0');
    await page.keyboard.press('ArrowLeft');
    await expect
      .poll(() => status.textContent())
      .toBe('90–95, Evidence 4.0 [3.0, 5.0], Backtest 3.0');
    await page.keyboard.press('Escape');
    await expect.poll(() => status.textContent()).toBe('');
    expect(await chart.locator('.chart-crosshair-band').isHidden()).toBe(true);
    // The pointer is in the band it is over.
    const box = await chart.locator('.chart-grid line').first().boundingBox();
    if (!box) {
      throw new Error('the grid is not drawn');
    }
    await page.mouse.move(box.x + box.width * 0.3, box.y);
    await expect.poll(() => status.textContent()).toMatch(/^85–90, /);
    await chart.locator('summary').click();
    await expect
      .poll(() => chart.locator('thead th').allTextContents())
      .toEqual(['Price', 'Evidence', 'Backtest']);
    expect(await chart.locator('tbody tr').first().locator('th, td').allTextContents()).toEqual([
      '80–85',
      '2.0 [0.5, 3.5]',
      '1.0',
    ]);
    expect(await chart.locator('tbody tr').last().locator('th, td').allTextContents()).toEqual([
      '95–97',
      '',
      '-2.0',
    ]);
    const { text } = await downloaded(
      page,
      chart.getByRole('link', { name: 'Download the buckets' }),
    );
    expect(text.split('\r\n')).toEqual([
      'Price,Evidence,Evidence low,Evidence high,Backtest',
      '80–85,2,0.5,3.5,1',
      '85–90,-1,-2.5,0.5,1.5',
      '90–95,4,3,5,3',
      '95–97,,,,-2',
      '',
    ]);
  });

  it('keeps its box and its gutter, empty or drawn', async () => {
    const { page } = await buckets({ before: true });
    const chart = page.locator('#buckets');
    const before = await measureBoxes(chart);
    expect(before).toMatch(/"plot":\["\d+","-?\d+","\d+","\d+"\]/);
    expect(await chart.locator('.chart-axis-y text').count()).toBe(0);
    expect(await chart.locator('.chart-zero').isHidden()).toBe(true);
    await chart.evaluate((element) => {
      const drawn = /** @type {CategoryChart} */ (element);
      drawn.categories = ['One', 'Two'];
      drawn.series = [
        { id: 'a', label: 'A', values: [{ value: 3 }, { value: -40_000, low: -90_000 }] },
      ];
    });
    await expect.poll(() => chart.locator('.chart-value:not([hidden])').count()).toBe(2);
    expect(await measureBoxes(chart)).toBe(before);
  });

  it('has its legend line before it is filled, and shows bars or markers in it', async () => {
    const { page } = await buckets({ before: true });
    const chart = page.locator('#buckets');
    const legend = chart.locator('.chart-legend');
    const box = () =>
      chart.evaluate(async (element) => {
        await new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
        const list = element.querySelector('.chart-legend')?.getBoundingClientRect();
        const picture = element.querySelector('svg')?.getBoundingClientRect();
        return JSON.stringify([list?.y, list?.height, picture?.y, picture?.height]);
      });
    const empty = await box();
    expect(await legend.locator('li').count()).toBe(0);
    await chart.evaluate((element) => {
      const drawn = /** @type {CategoryChart} */ (element);
      drawn.categories = ['One', 'Two'];
      drawn.series = [
        { id: 'a', label: 'Evidence', values: [{ value: 3 }, { value: 2 }] },
        { id: 'b', label: 'Backtest', values: [{ value: 1 }, { value: 4 }] },
      ];
    });
    await expect
      .poll(() => legend.locator('li').allTextContents())
      .toEqual(['Evidence', 'Backtest']);
    expect(await box()).toBe(empty);
    // The second series' bar is hatched in the legend as it is in the plot.
    const fills = await legend
      .locator('.chart-bar')
      .evaluateAll((bars) => bars.map((bar) => getComputedStyle(bar).fill));
    expect(fills[0]).toMatch(/^rgb/);
    expect(fills[1]).toMatch(/^url\(/);
    await chart.evaluate((element) => element.setAttribute('shape', 'point'));
    await expect.poll(() => legend.locator('.chart-marker[d]').count()).toBe(2);
    expect(await legend.locator('.chart-bar[width="0"]').count()).toBe(2);
  });

  it('follows forced colors: one color for every series, and still a solid bar beside a hatched one', async () => {
    const { page } = await buckets({ two: true });
    const chart = page.locator('#buckets');
    await page.emulateMedia({ forcedColors: 'active' });
    const strokes = await chart.locator('.chart-series > g').evaluateAll((groups) =>
      groups.map((group) => {
        const bar = group.querySelector('.chart-value:not([hidden]) .chart-bar');
        return bar ? [getComputedStyle(bar).stroke, getComputedStyle(bar).fill] : [];
      }),
    );
    expect(strokes[0]?.[0]).toBe(strokes[1]?.[0]);
    expect(strokes[0]?.[1]).not.toBe(strokes[1]?.[1]);
  });
});

describe('a distribution chart', () => {
  it('draws a bar for each bin, as tall as its count, and marks statistics', async () => {
    const { page } = await delays();
    const chart = page.locator('#delays');
    expect(await chart.getByRole('img', { name: 'Delay to fill' }).isVisible()).toBe(true);
    const drawn = await chart.evaluate((element) => {
      const number = (/** @type {Element | null} */ target, /** @type {string} */ name) =>
        Number(target?.getAttribute(name));
      const clip = element.querySelector('clipPath rect');
      return {
        left: number(clip, 'x'),
        width: number(clip, 'width'),
        bars: [...element.querySelectorAll('.chart-bar')].map((bar) => ({
          x: number(bar, 'x'),
          width: number(bar, 'width'),
          height: number(bar, 'height'),
        })),
        mean: number(element.querySelector('[data-statistic="mean"] line'), 'x1'),
      };
    });
    expect(drawn.bars).toHaveLength(5);
    const heights = drawn.bars.map((bar) => bar.height);
    const [tallest] = heights;
    if (tallest === undefined) {
      throw new Error('the bars are not drawn');
    }
    // Counts of 8, 6, 3, 2 and 1.
    expect(heights.map((height) => Math.round((height / tallest) * 8))).toEqual([8, 6, 3, 2, 1]);
    // Each bar fills its fifth of the plot, but for the gap between two.
    expect(drawn.bars[1]?.x).toBeCloseTo(drawn.left + drawn.width / 5 + 1, 0);
    expect(drawn.bars[1]?.width).toBeCloseTo(drawn.width / 5 - 2, 0);
    // The mean, 3.1 of 10, is 31 hundredths across.
    expect(drawn.mean).toBeCloseTo(drawn.left + drawn.width * 0.31, 0);
    expect(await chart.locator('.chart-statistic:not([hidden]) text').allTextContents()).toEqual([
      'Mean',
      'p50',
      'p90',
    ]);
    // The mean and the median are close: their labels keep apart, inside the plot.
    const labels = await chart.locator('.chart-statistic:not([hidden]) text').evaluateAll((texts) =>
      texts.map((label) => {
        const rect = label.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      }),
    );
    const [mean, median] = labels;
    if (!mean || !median) {
      throw new Error('the labels are not drawn');
    }
    expect(apart(mean, median)).toBe(true);
    // The axis counts whole fills.
    const counts = await chart.locator('.chart-axis-y text').allTextContents();
    expect(counts.every((count) => /^\d+$/.test(count))).toBe(true);
    expect(Number(counts.at(-1))).toBeGreaterThanOrEqual(8);
  });

  it('draws each value as a dot, stacked in its bin, as a strip', async () => {
    const { page } = await delays('strip');
    const chart = page.locator('#delays');
    await expect.poll(() => chart.locator('.chart-dots circle').count()).toBe(20);
    expect(await chart.locator('.chart-bars').isHidden()).toBe(true);
    const columns = await chart.locator('.chart-dots circle').evaluateAll((dots) => {
      /** @type {Map<string, number>} */
      const counted = new Map();
      for (const dot of dots) {
        const at = dot.getAttribute('cx') ?? '';
        counted.set(at, (counted.get(at) ?? 0) + 1);
      }
      return [...counted.entries()]
        .toSorted((a, b) => Number(a[0]) - Number(b[0]))
        .map((entry) => entry[1]);
    });
    expect(columns).toEqual([8, 6, 3, 2, 1]);
    // The dots do not overlap: a column's are a diameter apart.
    const stack = await chart.locator('.chart-dots circle').evaluateAll((dots) =>
      dots.slice(0, 2).map((dot) => ({
        cy: Number(dot.getAttribute('cy')),
        r: Number(dot.getAttribute('r')),
      })),
    );
    const [lower, upper] = stack;
    if (!lower || !upper) {
      throw new Error('the dots are not drawn');
    }
    expect(lower.cy - upper.cy).toBeGreaterThanOrEqual(lower.r * 2);
  });

  it('has the crosshair, the table and the CSV, and keeps its box', async () => {
    const { page } = await delays();
    const chart = page.locator('#delays');
    const status = chart.getByRole('status');
    await chart.locator('svg.chart').focus();
    await page.keyboard.press('Home');
    await expect.poll(() => status.textContent()).toBe('0–2, 8');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => status.textContent()).toBe('2–4, 6');
    await page.keyboard.press('End');
    await expect.poll(() => status.textContent()).toBe('8–10, 1');
    expect(await chart.locator('.chart-crosshair-band').isVisible()).toBe(true);
    await chart.locator('summary').click();
    await expect
      .poll(() => chart.locator('thead th').allTextContents())
      .toEqual(['Seconds', 'Fills']);
    expect(await chart.locator('tbody tr').first().locator('th, td').allTextContents()).toEqual([
      '0–2',
      '8',
    ]);
    expect(await chart.locator('tbody tr').count()).toBe(5);
    // The disclosure opens over a moment, and its chart is measured once it has.
    let before = '';
    await expect
      .poll(async () => {
        const now = await measureBoxes(chart);
        const same = now === before;
        before = now;
        return same;
      })
      .toBe(true);
    // Thirty more fills in the first bin: the axis grows inside the same plot, in the same bins.
    await chart.evaluate((element) => {
      /** @type {DistributionChart} */ (element).appendValues(
        ...Array.from({ length: 30 }, () => 1),
      );
    });
    await expect
      .poll(() => chart.locator('tbody tr').first().locator('th, td').allTextContents())
      .toEqual(['0–2', '38']);
    expect(await measureBoxes(chart)).toBe(before);
    const { text } = await downloaded(
      page,
      chart.getByRole('link', { name: 'Download the delays' }),
    );
    expect(text.split('\r\n')).toEqual([
      'from,to,Fills',
      '0,2,38',
      '2,4,6',
      '4,6,3',
      '6,8,2',
      '8,10,1',
      '',
    ]);
  });
});

describe('the charts', () => {
  for (const chart of [
    { name: 'line', id: '#chart', rows: 10, show: () => draw() },
    { name: 'category', id: '#buckets', rows: 4, show: () => buckets() },
    { name: 'distribution', id: '#delays', rows: 5, show: () => delays() },
  ]) {
    it(`hear a ${chart.name} chart tell of a drawing, once for the changes of a frame`, async () => {
      const { page } = await chart.show();
      const heard = await page.locator(chart.id).evaluate(async (element) => {
        const frames = () =>
          new Promise((done) => {
            requestAnimationFrame(() => requestAnimationFrame(done));
          });
        let drawings = 0;
        document.body.addEventListener('draw', (event) => {
          drawings += event.target === element ? 1 : 0;
        });
        // The chart may still be drawn again as the page around it settles to
        // its size; it is idle once a pair of frames passes without a drawing.
        for (let settled = -1; settled !== drawings;) {
          settled = drawings;
          await frames();
        }
        drawings = 0;
        await frames();
        const idle = drawings;
        element.setAttribute('reserve-y', '0,000,000');
        element.setAttribute('x-label', 'Another');
        const pending = drawings;
        await frames();
        return { idle, pending, drawings };
      });
      expect(heard).toEqual({ idle: 0, pending: 0, drawings: 1 });
    });

    it(`fill a ${chart.name} chart's table in a disclosure that opens over a moment as it opens`, async () => {
      const { page } = await chart.show();
      // A disclosure as a design system animates it: what it discloses is not
      // shown when it toggles, only as its transition runs.
      await page.evaluate(() => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`
          details { interpolate-size: allow-keywords; }
          details::details-content {
            block-size: 0;
            overflow: clip;
            transition: block-size 400ms, content-visibility 400ms allow-discrete;
          }
          details[open]::details-content { block-size: auto; }
        `);
        document.adoptedStyleSheets.push(sheet);
      });
      const element = page.locator(chart.id);
      expect(await element.locator('tbody tr').count()).toBe(0);
      // Filled in the turn the disclosure toggles, before its content has grown: no waiting.
      const filled = await element.evaluate(
        (host) =>
          new Promise((done) => {
            host.addEventListener(
              'toggle',
              () =>
                queueMicrotask(() => {
                  done({
                    rows: host.querySelectorAll('tbody tr').length,
                    address: host.querySelector('a[download]')?.getAttribute('href') ?? '',
                  });
                }),
              { capture: true, once: true },
            );
            host.querySelector('summary')?.click();
          }),
      );
      expect(filled.rows).toBe(chart.rows);
      expect(filled.address).toMatch(/^blob:/);
      await expect.poll(() => element.locator('tbody tr').first().isVisible()).toBe(true);
    });
  }

  it('pass the accessibility checker drawn, with a table open, in the light and the dark appearance', async () => {
    const { page } = await draw();
    await page.locator('#chart summary').click();
    await expect.poll(() => page.locator('#chart tbody tr').count()).toBe(10);
    expect(await violations(page, { part: true })).toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await violations(page, { part: true })).toEqual([]);
  });

  it('pass the accessibility checker with a category chart and a distribution chart drawn', async () => {
    const { page } = await buckets({ two: true });
    expect(await violations(page, { part: true })).toEqual([]);
    const other = await delays();
    expect(await violations(other.page, { part: true })).toEqual([]);
  });

  it('fit from a phone to a desktop window, and at the largest text sizes', async () => {
    expect(await overflowing(pages, 'charts')).toEqual([]);
  });
});
