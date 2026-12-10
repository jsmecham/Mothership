import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { desktop, overflowing, startPages, violations } from '#support/pages.js';

/** @import { Locator, Page } from 'playwright' */
/** @import { CategoryChart } from '../../charts/category-chart.js' */
/** @import { DistributionChart } from '../../charts/distribution-chart.js' */
/** @import { LineChart } from '../../charts/line-chart.js' */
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

  it('re-reads its table, and puts its crosshair away, when its horizontal domain changes', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await chart.locator('summary').click();
    const first = () => chart.locator('tbody tr th').first().textContent();
    await expect.poll(first).toBe('May 1, 2026, 12:00:00 PM');
    await chart.locator('svg').first().focus();
    await page.keyboard.press('Home');
    await expect.poll(() => chart.locator('[role="status"]').textContent()).not.toBe('');
    const told = chart.evaluate(
      (element) =>
        new Promise((done) => {
          element.addEventListener(
            'crosshair',
            (event) => done(/** @type {CustomEvent} */ (event).detail),
            { once: true },
          );
        }),
    );
    await chart.evaluate((element, start) => {
      // Highest first: the axis runs backwards, and so does the table.
      /** @type {LineChart} */ (element).domainX = [start + 300_000, start];
    }, START);
    expect(await told).toBeNull();
    expect(await chart.locator('[role="status"]').textContent()).toBe('');
    await expect.poll(first).toBe('May 1, 2026, 12:04:30 PM');
  });

  it('reads the crosshair again in the words of an announce given while it is shown', async () => {
    const { page } = await draw();
    const chart = page.locator('#chart');
    await chart.locator('svg').first().focus();
    await page.keyboard.press('Home');
    const status = chart.locator('[role="status"]');
    await expect.poll(() => status.textContent()).not.toBe('');
    await chart.evaluate((element) => {
      /** @type {LineChart} */ (element).announce = (position) => `At ${position.index}`;
    });
    expect(await status.textContent()).toBe('At 0');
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

  it('take the data a page gave them before they were defined', async () => {
    const { page } = await open();
    const drawn = await page.evaluate(async () => {
      /** @type {Record<string, (element: any) => void>} */
      const given = {
        'line-chart': (element) => {
          element.series = [
            {
              id: 'a',
              label: 'A',
              points: [
                { x: 0, y: 1 },
                { x: 1, y: 2 },
              ],
            },
          ];
        },
        'category-chart': (element) => {
          element.categories = ['One'];
          element.series = [{ id: 'a', label: 'A', values: [{ value: 3 }] }];
        },
        'distribution-chart': (element) => {
          element.values = [1, 2, 2, 3];
        },
        'spark-line': (element) => {
          element.points = [
            { x: 0, y: 1 },
            { x: 1, y: 2 },
          ];
        },
      };
      /** @type {Record<string, number>} */
      const marks = {};
      for (const [name, give] of Object.entries(given)) {
        const late = `late-${name}`;
        const element = document.createElement(late);
        element.setAttribute('label', late);
        give(element);
        document.body.append(element);
        const defined = /** @type {any} */ (customElements.get(name));
        defined.define.call(class extends defined {}, late);
        await new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        });
        marks[name] =
          name === 'spark-line'
            ? (element.querySelector('.chart-line')?.getAttribute('d') ?? '').length
            : /** @type {any} */ (element).csv.split('\r\n').filter(Boolean).length - 1;
      }
      return marks;
    });
    for (const [name, count] of Object.entries(drawn)) {
      expect(count, name).toBeGreaterThan(0);
    }
  });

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
