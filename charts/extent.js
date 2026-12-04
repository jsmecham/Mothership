// What the values span.

/** @import { Domain } from './series.js' */

/**
 * The lowest and the highest of the finite values; null where there is none.
 *
 * @param {Iterable<number>} values
 * @returns {Domain | null}
 */
export function extent(values) {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (!Number.isFinite(value)) {
      continue;
    }
    if (value < low) {
      low = value;
    }
    if (value > high) {
      high = value;
    }
  }
  return low <= high ? [low, high] : null;
}
