// A timeline of three feeds over two days, an hour a cell, and a calendar of one
// feed over a week, a day a column and an hour a row, every level among them;
// then two markets' trades over a day, by a legend of the page's own: its
// levels, their colors from the tokens and their words.

/** @import { IntervalGrid, IntervalLevel } from '../../elements/interval-grid.js' */

/** @type {IntervalLevel[]} */
const LEVELS = ['normal', 'routine', 'caution', 'warning', 'critical', 'none'];

/**
 * The level of an hour: mostly normal, with each other level here and there.
 *
 * @param {number} hour
 * @returns {IntervalLevel}
 */
const levelOf = (hour) => (hour % 7 === 3 ? LEVELS[((hour / 7) % LEVELS.length) | 0] : 'normal');

/**
 * @param {string} feed
 * @param {number} hour
 */
const cell = (feed, hour) => ({
  from: hour,
  to: hour + 1,
  level: levelOf(hour),
  label: `Hour ${hour + 1}, ${feed}: ${levelOf(hour)}`,
});

const timeline = /** @type {IntervalGrid} */ (document.getElementById('timeline'));
timeline.columns = Array.from({ length: 48 }, (_, hour) => ({
  label: `Hour ${hour + 1}`,
  tick: hour % 6 === 0 ? `${hour + 1}` : '',
}));
timeline.rows = ['coinbase', 'binance-us', 'Check'].map((feed) => ({
  label: feed,
  tick: feed,
  cells: Array.from({ length: 48 }, (_, hour) => cell(feed, hour)),
}));

const calendar = /** @type {IntervalGrid} */ (document.getElementById('calendar'));
calendar.columns = Array.from({ length: 7 }, (_, day) => ({
  label: `Day ${day + 1}`,
  tick: `${day + 1}`,
}));
calendar.rows = Array.from({ length: 24 }, (_, hour) => ({
  label: `${hour}:00`,
  tick: hour % 6 === 0 ? `${hour}:00` : '',
  cells: Array.from({ length: 7 }, (_, day) => cell('coinbase', day * 24 + hour)),
}));

/** @typedef {'win' | 'loss' | 'refusal' | 'none'} Outcome */

// The page's own styles: each of its levels takes a token for its color.
const legend = new CSSStyleSheet();
legend.replaceSync(`
  #trades {
    --interval-grid-level-win: var(--green);
    --interval-grid-level-loss: var(--red);
    --interval-grid-level-refusal: var(--orange);
  }
`);
document.adoptedStyleSheets.push(legend);

/** @type {Outcome[]} */
const OUTCOMES = ['win', 'win', 'loss', 'none', 'win', 'refusal', 'none', 'loss'];

const trades = /** @type {IntervalGrid<Outcome>} */ (document.getElementById('trades'));
trades.legend = [
  { level: 'win', label: 'Win' },
  { level: 'loss', label: 'Loss' },
  { level: 'refusal', label: 'Refused' },
];
trades.columns = Array.from({ length: 24 }, (_, hour) => ({
  label: `${hour}:00`,
  tick: hour % 6 === 0 ? `${hour}:00` : '',
}));
trades.rows = ['BTC', 'ETH'].map((market, row) => ({
  label: market,
  tick: market,
  cells: Array.from({ length: 24 }, (_, hour) => {
    const level = OUTCOMES[(hour + row * 3) % OUTCOMES.length];
    return { from: hour, to: hour + 1, level, label: `${market}, ${hour}:00: ${level}` };
  }),
}));
