// The data the docs site's samples of elements that draw data are given. Each
// sample is found by its id, on the page that shows it.

/** @import { CategoryChart } from '../charts/category-chart.js' */
/** @import { DistributionChart } from '../charts/distribution-chart.js' */
/** @import { LineChart } from '../charts/line-chart.js' */

/** Midnight UTC on the first day the samples show, and a day. */
const MONDAY = Date.UTC(2026, 5, 1);
const DAY = 86_400_000;

const popover = document.getElementById('sample-anchored-popover');
const opener = document.getElementById('sample-anchored-popover-opener');
if (popover && opener) {
  /** @type {import('../elements/anchored-popover.js').AnchoredPopover} */ (popover).anchor =
    opener;
}

const gauge = document.getElementById('sample-segment-gauge');
if (gauge) {
  const ring = /** @type {import('../elements/segment-gauge.js').SegmentGauge} */ (gauge);
  ring.segments = [
    { state: 'positive', fraction: 1 },
    { state: 'positive', fraction: 1 },
    { state: 'caution', fraction: 0.6 },
    { state: 'off', fraction: 0 },
  ];
  ring.center = '2 of 4';
}

const timeline = document.getElementById('sample-timeline-list');
if (timeline) {
  /** @type {import('../elements/timeline-list.js').TimelineList} */ (timeline).entries = [
    { key: 'placed', time: '9:02', text: 'The order was placed.', tone: 'neutral' },
    { key: 'packed', time: '9:40', text: 'It was packed.', tone: 'positive' },
    { key: 'late', time: '11:15', text: 'The van left late.', tone: 'caution' },
    { key: 'due', time: '13:00', text: 'It is due at the door.', tone: 'pending' },
  ];
}

const grid = document.getElementById('sample-interval-grid');
if (grid) {
  /** @type {Array<'normal' | 'routine' | 'caution' | 'warning'>} */
  const day = ['normal', 'normal', 'routine', 'normal', 'caution', 'normal', 'warning', 'normal'];
  /** @type {import('../elements/interval-grid.js').IntervalGrid} */ (grid).rows = [
    'Backups',
    'Sync',
  ].map((name, row) => ({
    label: name,
    tick: name,
    cells: day.map((level, hour) => {
      const shown = row === 0 ? level : 'normal';
      return {
        from: hour,
        to: hour + 1,
        level: shown,
        label: `${name}, ${hour * 3}:00 to ${hour * 3 + 3}:00: ${shown}`,
      };
    }),
  }));
}

function giveLineChart() {
  const chart = /** @type {LineChart | null} */ (document.getElementById('sample-line-chart'));
  if (!chart) {
    return;
  }
  chart.formatY = (value) => value.toFixed(0);
  chart.formatTickX = (value) =>
    new Date(value).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
  chart.series = [
    {
      id: 'completed',
      label: 'Completed',
      area: true,
      points: [4, 6, 5, 8, 7, 9, 11].map((y, day) => ({ x: MONDAY + day * DAY, y })),
    },
    {
      id: 'added',
      label: 'Added',
      shape: 'step',
      points: [6, 5, 7, 6, 8, 7, 9].map((y, day) => ({ x: MONDAY + day * DAY, y })),
    },
  ];
  chart.references = [{ id: 'goal', label: 'Goal', y: 8 }];
}

function giveCategoryChart() {
  const chart = /** @type {CategoryChart | null} */ (
    document.getElementById('sample-category-chart')
  );
  if (!chart) {
    return;
  }
  chart.formatY = (value) => value.toFixed(0);
  chart.categories = ['Groceries', 'Today', 'Work', 'Home'];
  chart.series = [
    { id: 'open', label: 'Open', values: [{ value: 5 }, { value: 3 }, { value: 7 }, { value: 2 }] },
    { id: 'done', label: 'Done', values: [{ value: 8 }, { value: 4 }, { value: 6 }, { value: 5 }] },
  ];
}

function giveDistributionChart() {
  const chart = /** @type {DistributionChart | null} */ (
    document.getElementById('sample-distribution-chart')
  );
  if (!chart) {
    return;
  }
  chart.formatX = (value) => value.toFixed(0);
  chart.formatY = (value) => value.toFixed(0);
  chart.domainX = [0, 16];
  chart.values = [1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 7, 9, 12, 15];
  chart.statistics = [{ id: 'median', label: 'Median', x: 3.5 }];
}

giveLineChart();
giveCategoryChart();
giveDistributionChart();
