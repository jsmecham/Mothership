// A gap in a series: a point at a position the series has no value at. A page
// writes one where its data has a hole, so that the series' line stops at the
// value before the hole and starts again at the value after it.

/** @import { Point, ValuedPoint } from './series.js' */

/**
 * Whether a point has a value: a point with none, or no point, is a gap.
 *
 * @param {Point | null | undefined} point
 * @returns {point is ValuedPoint}
 */
export function valued(point) {
  return point !== null && point !== undefined && Number.isFinite(point.y);
}
