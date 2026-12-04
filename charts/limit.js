// The limits of a vertical axis: the domain a chart whose data decides it
// keeps, and a value held to the plot's edges.

/** @import { Domain } from './series.js' */

/**
 * The vertical domain a chart whose data decides it keeps: the nice domain of
 * the data held inside `limit`, whichever way round the limit is given. With
 * no limit, the nice domain.
 *
 * @param {Domain} nice
 * @param {Domain | null} limit
 * @returns {Domain}
 */
export function limitedDomain(nice, limit) {
  if (!limit) {
    return nice;
  }
  return [
    Math.max(nice[0], Math.min(limit[0], limit[1])),
    Math.min(nice[1], Math.max(limit[0], limit[1])),
  ];
}

/**
 * A value held to the closed interval from `low` to `high`, the plot's edges
 * for a clamped chart.
 *
 * @param {number} value
 * @param {number} low
 * @param {number} high
 */
export function clampToDomain(value, low, high) {
  return Math.min(high, Math.max(low, value));
}
