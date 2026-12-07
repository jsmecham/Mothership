// The data the docs site's samples of elements that draw data are given, and
// the work the sample refresh control waits on. Each sample is found by its id,
// on the page that shows it.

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

const refreshControl = document.getElementById('sample-refresh-control');
if (refreshControl) {
  const control = /** @type {import('../elements/refresh-control.js').RefreshControl} */ (
    refreshControl
  );
  // There is nothing to fetch, so a refresh lasts a moment that stands in for one.
  control.addEventListener('refresh', (event) => {
    if (event instanceof CustomEvent) {
      const moment = new Promise((done) => {
        setTimeout(done, 1000);
      });
      event.detail.waitUntil(moment);
    }
  });
  document
    .getElementById('sample-refresh-control-button')
    ?.addEventListener('click', () => void control.refresh());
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

const weeks = document.getElementById('sample-interval-grid-legend');
if (weeks) {
  /** @typedef {'done' | 'late' | 'missed' | 'none'} Kept How a day's reminders went. */
  /** @type {Kept[]} */
  const days = ['done', 'done', 'late', 'done', 'missed', 'done', 'none'];
  const lists = /** @type {import('../elements/interval-grid.js').IntervalGrid<Kept>} */ (weeks);
  lists.legend = [
    { level: 'done', label: 'Done' },
    { level: 'late', label: 'Late' },
    { level: 'missed', label: 'Missed' },
  ];
  lists.rows = ['Groceries', 'Work'].map((name, row) => ({
    label: name,
    tick: name,
    cells: Array.from({ length: 14 }, (_, day) => {
      const kept = days[(day + row * 2) % days.length];
      return { from: day, to: day + 1, level: kept, label: `${name}, day ${day + 1}: ${kept}` };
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

function giveLineChartView() {
  const chart = /** @type {LineChart | null} */ (document.getElementById('sample-line-chart-view'));
  if (!chart) {
    return;
  }
  // Half a year of days that ends with the week the other samples show, four weeks of it in view.
  const days = 182;
  const last = MONDAY + 6 * DAY;
  chart.formatY = (value) => value.toFixed(0);
  chart.formatX = (value) =>
    new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
  chart.formatTickX = (value) =>
    new Date(value).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  chart.series = [
    {
      id: 'completed',
      label: 'Completed',
      area: true,
      points: Array.from({ length: days }, (_, day) => ({
        x: last - (days - 1 - day) * DAY,
        y: 6 + Math.round(3 * Math.sin(day / 9) + 2 * Math.sin(day / 2.3)),
      })),
    },
  ];
  chart.domainY = [0, 12];
  chart.extentX = [last - (days - 1) * DAY, last];
  chart.domainX = [last - 28 * DAY, last];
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
giveLineChartView();
giveCategoryChart();
giveDistributionChart();
