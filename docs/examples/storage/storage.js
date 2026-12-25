// The Storage example's own JavaScript: it gives the charts and the status
// elements their data, switches the chart of storage used between a week, a
// month and a year, and pauses and resumes the backup. The library does the
// rest.

/** @import { DistributionChart } from '../../../charts/distribution-chart.js' */
/** @import { LineChart } from '../../../charts/line-chart.js' */
/** @import { IntervalGrid } from '../../../elements/interval-grid.js' */
/** @import { SegmentGauge } from '../../../elements/segment-gauge.js' */
/** @import { TimelineList } from '../../../elements/timeline-list.js' */

// The library registers its elements as it loads; their data waits for them.
await Promise.all(
  ['line-chart', 'distribution-chart', 'timeline-list', 'segment-gauge', 'interval-grid'].map(
    (name) => customElements.whenDefined(name),
  ),
);

const DAY = 24 * 60 * 60 * 1000;
/** The last day the chart shows: November 30, 2026, at midnight UTC. */
const LAST = Date.UTC(2026, 10, 30);

/** The gigabytes in use at the end of each of the last seven days: the sum of the kinds listed. */
const THIS_WEEK = [153, 157, 162, 164, 167, 169, 172];
/** The days of the month before them, with a clear-out partway along. */
const BEFORE = [
  138, 139, 141, 140, 142, 143, 145, 146, 148, 149, 151, 140, 141, 140, 142, 143, 145, 144, 146,
  148, 149, 150, 152,
];

/** @type {Record<string, { step: number, used: number[], tick: Intl.DateTimeFormatOptions }>} */
const PERIODS = {
  week: { step: DAY, used: THIS_WEEK, tick: { weekday: 'short', timeZone: 'UTC' } },
  month: {
    step: DAY,
    used: [...BEFORE, ...THIS_WEEK],
    tick: { month: 'short', day: 'numeric', timeZone: 'UTC' },
  },
  year: {
    step: 30 * DAY,
    used: [96, 101, 108, 112, 119, 116, 122, 127, 131, 126, 137, 172],
    tick: { month: 'short', timeZone: 'UTC' },
  },
};

const usage = /** @type {LineChart} */ (document.getElementById('usage'));
usage.formatY = (value) => `${value.toFixed(0)} GB`;
usage.formatX = (value) =>
  new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

/** Show the chart of storage used over one period. */
function show(/** @type {string} */ period) {
  const { step, used, tick } = PERIODS[period];
  const points = used.map((y, index) => ({ x: LAST - (used.length - 1 - index) * step, y }));
  usage.formatTickX = (value) => new Date(value).toLocaleDateString(undefined, tick);
  usage.series = [{ id: 'used', label: 'Used', area: true, points }];
  usage.references = [{ id: 'plan', label: 'Plan', y: 200 }];
}

show('week');

document.addEventListener('input', (event) => {
  const control = event.target;
  if (control instanceof HTMLInputElement && control.name === 'period') {
    show(control.value);
  }
});

const sizes = /** @type {DistributionChart} */ (document.getElementById('file-sizes'));
sizes.formatX = (value) => value.toFixed(0);
sizes.formatY = (value) => value.toFixed(0);
sizes.domainX = [0, 100];
// Many small files and a few large ones: a size for each of 80 files.
sizes.values = Array.from({ length: 80 }, (_, index) => 2 + ((index * 37) % 97) ** 2 / 100);
sizes.statistics = [{ id: 'median', label: 'Median', x: 24 }];

const activity = /** @type {TimelineList} */ (document.getElementById('backup-activity'));
activity.entries = [
  { key: 'mac', time: '18:30', text: 'Backups of the Mac were paused yesterday.', tone: 'neutral' },
  {
    key: 'iphone',
    time: '2:00',
    text: 'The iPhone missed its backup: it was not on Wi-Fi.',
    tone: 'caution',
  },
  { key: 'ipad', time: '9:41', text: 'The iPad backed up.', tone: 'positive' },
  { key: 'next', time: '23:00', text: 'The iPhone backs up tonight.', tone: 'pending' },
];

const gauge = /** @type {SegmentGauge} */ (document.getElementById('devices-gauge'));
gauge.segments = [
  { state: 'positive', fraction: 1 },
  { state: 'caution', fraction: 0.5 },
  { state: 'off', fraction: 0 },
];
gauge.center = '1 of 3';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/**
 * Each device's week: backed up, missed, or not backed up because it was paused.
 * @type {Record<string, ('normal' | 'caution' | 'none')[]>}
 */
const WEEK = {
  iPhone: ['normal', 'normal', 'normal', 'normal', 'normal', 'caution', 'caution'],
  iPad: ['normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal'],
  Mac: ['normal', 'normal', 'normal', 'none', 'none', 'none', 'none'],
};
const WORDS = { normal: 'Backed up', caution: 'Missed', none: 'Paused' };

const week = /** @type {IntervalGrid} */ (document.getElementById('backups-week'));
week.legend = [
  { level: 'normal', label: WORDS.normal },
  { level: 'caution', label: WORDS.caution },
  { level: 'none', label: WORDS.none },
];
week.columns = DAYS.map((day) => ({ label: day, tick: day.slice(0, 1) }));
week.rows = Object.entries(WEEK).map(([device, levels]) => ({
  label: device,
  tick: device,
  cells: levels.map((level, day) => ({
    from: day,
    to: day + 1,
    level,
    label: `${device}, ${DAYS[day]}: ${WORDS[level].toLowerCase()}`,
  })),
}));

const pause = /** @type {HTMLButtonElement} */ (document.getElementById('pause-backup'));
const state = /** @type {HTMLElement} */ (document.getElementById('backup-state'));
pause.addEventListener('click', () => {
  const paused = pause.textContent === 'Resume';
  pause.textContent = paused ? 'Pause' : 'Resume';
  state.textContent = paused ? 'Backing up photos' : 'Backup paused';
});
