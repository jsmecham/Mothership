// Scales: the mapping between a value and its position on an axis, with the
// ticks of the axis. A time scale is a linear scale of instants whose ticks are
// the clock's and the calendar's.
import { niceTicks } from './ticks.js';
import { timeTicks } from './time-ticks.js';

/** @import { Domain } from './series.js' */

/**
 * @typedef {object} Scale
 * @property {Domain} domain
 * @property {Domain} range The positions of the domain's two ends; the second
 *   may be the smaller, as on a vertical axis.
 * @property {(value: number) => number} position The position of a value;
 *   values outside the domain map outside the range.
 * @property {(position: number) => number} value The value at a position.
 * @property {(count: number) => Array<number>} ticks The values inside the
 *   domain a person expects an axis to name, in at most `count` parts for
 *   numbers and about as many for time.
 */

/**
 * @param {Domain} domain
 * @param {Domain} range
 * @param {Scale['ticks']} ticks
 * @returns {Scale}
 */
function linear(domain, range, ticks) {
  const [from, to] = domain;
  const [start, end] = range;
  const span = to - from;
  return {
    domain,
    range,
    // A domain of one value has no slope: everything sits in the middle of the range.
    position: (value) =>
      span === 0 ? (start + end) / 2 : start + ((value - from) / span) * (end - start),
    value: (position) =>
      end === start ? from : from + ((position - start) / (end - start)) * span,
    ticks,
  };
}

/**
 * A linear scale of numbers, with nice ticks.
 *
 * @param {Domain} domain
 * @param {Domain} range
 * @returns {Scale}
 */
export function linearScale(domain, range) {
  return linear(domain, range, (count) => niceTicks(domain[0], domain[1], count));
}

/**
 * A linear scale of instants, with ticks on the zone's clock and calendar.
 *
 * @param {Domain} domain
 * @param {Domain} range
 * @param {string} [timeZone]
 * @returns {Scale}
 */
export function timeScale(domain, range, timeZone) {
  return linear(domain, range, (count) => timeTicks(domain[0], domain[1], count, timeZone));
}
