// The Storage example's own JavaScript: it gives the charts and the status
// elements their data, switches the chart of storage used between a week, a
// month and a year, and pauses and resumes the backup. The library does the
// rest.

/** @import { DistributionChart } from '../../../charts/distribution-chart.js' */
/** @import { AnchoredPopover } from '../../../elements/anchored-popover.js' */
/** @import { LineChart } from '../../../charts/line-chart.js' */
/** @import { IntervalGrid } from '../../../elements/interval-grid.js' */
/** @import { SegmentGauge } from '../../../elements/segment-gauge.js' */
/** @import { TimelineList } from '../../../elements/timeline-list.js' */

const DAY = 24 * 60 * 60 * 1000;
/** The last day the chart shows: November 30, 2026, at midnight UTC. */
const LAST = Date.UTC(2026, 10, 30);

/**
 * The gigabytes in use on each of a number of days, ending on the last, as a
 * steady rise with a little noise and a clear-out a third of the way along.
 */
function used(/** @type {number} */ days, /** @type {number} */ step) {
  return Array.from({ length: days }, (_, index) => {
    const along = index / (days - 1);
    const noise = Math.sin(index * 1.7) * 1.5;
    const clearOut = along > 0.33 ? -9 : 0;
    return {
      x: LAST - (days - 1 - index) * step,
      y: Math.round(138 + along * 43 + noise + clearOut),
    };
  });
}

/** @type {Record<string, { points: { x: number, y: number }[], tick: Intl.DateTimeFormatOptions }>} */
const PERIODS = {
  week: { points: used(7, DAY), tick: { weekday: 'short', timeZone: 'UTC' } },
  month: { points: used(30, DAY), tick: { month: 'short', day: 'numeric', timeZone: 'UTC' } },
  year: { points: used(12, 30 * DAY), tick: { month: 'short', timeZone: 'UTC' } },
};

const usage = /** @type {LineChart} */ (document.getElementById('usage'));
usage.formatY = (value) => `${value.toFixed(0)} GB`;
usage.formatX = (value) =>
  new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

/** Show the chart of storage used over one period. */
function show(/** @type {string} */ period) {
  const { points, tick } = PERIODS[period];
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
  { key: 'mac', time: 'Thu', text: 'Backups of the Mac were paused.', tone: 'neutral' },
  {
    key: 'iphone',
    time: '2:00 AM',
    text: 'The iPhone missed its backup: it was not on Wi-Fi.',
    tone: 'caution',
  },
  { key: 'ipad', time: '9:41 AM', text: 'The iPad backed up.', tone: 'positive' },
  { key: 'next', time: '11:00 PM', text: 'The iPhone backs up tonight.', tone: 'pending' },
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
const WORDS = { normal: 'backed up', caution: 'missed', none: 'paused' };

const week = /** @type {IntervalGrid} */ (document.getElementById('backups-week'));
week.columns = DAYS.map((day) => ({ label: day, tick: day.slice(0, 1) }));
week.rows = Object.entries(WEEK).map(([device, levels]) => ({
  label: device,
  tick: device,
  cells: levels.map((level, day) => ({
    from: day,
    to: day + 1,
    level,
    label: `${device}, ${DAYS[day]}: ${WORDS[level]}`,
  })),
}));

// The popover that compares the plans opens beside the button that opens it.
const plans = /** @type {AnchoredPopover} */ (document.getElementById('plans'));
plans.anchor = document.getElementById('plans-button');

const pause = /** @type {HTMLButtonElement} */ (document.getElementById('pause-backup'));
const state = /** @type {HTMLElement} */ (document.getElementById('backup-state'));
pause.addEventListener('click', () => {
  const paused = pause.textContent === 'Resume';
  pause.textContent = paused ? 'Pause' : 'Resume';
  state.textContent = paused ? 'Backing up photos' : 'Backup paused';
});
