// What the values span.

/** @import { Domain } from './series.js' */

/**
 * The lowest and the highest of the finite values; null where there is none.
 * A value that is null, as a gap's is, is none.
 *
 * @param {Iterable<number | null>} values
 * @returns {Domain | null}
 */
export function extent(values) {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (value === null || !Number.isFinite(value)) {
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
