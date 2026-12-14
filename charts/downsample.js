// Downsampling for a long series: a line drawn through more points than it has
// pixel columns shows, in each column, only the span of the values there, so
// that span is all that is kept.
import { valued } from './gap.js';

/** @import { Point } from './series.js' */

/** The most points a column keeps: its first, its lowest, its highest and its last. */
const KEPT = 4;

/**
 * The points a line through `points` needs when `from`..`to` is drawn
 * `columns` pixels wide: in each column the first and the last point, so the
 * line enters and leaves where it did, and the lowest and the highest, so no
 * spike is lost, in their order. Gaps are kept. The points ascend or descend in
 * `x`, and the domain may run either way; a series short enough that nothing
 * would be dropped is returned as it is.
 *
 * @param {ReadonlyArray<Point>} points
 * @param {number} columns
 * @param {number} from
 * @param {number} to
 * @returns {ReadonlyArray<Point>}
 */
export function downsample(points, columns, from, to) {
  const count = Math.floor(columns);
  if (count < 1 || points.length <= count * KEPT || to === from || !Number.isFinite(to - from)) {
    return points;
  }
  /** @type {Array<Point>} */
  const out = [];
  let column = Number.NaN;
  let first = -1;
  let low = -1;
  let high = -1;
  let last = -1;
  const flush = () => {
    for (const index of [...new Set([first, low, high, last])].toSorted((a, b) => a - b)) {
      const point = points[index];
      if (point) {
        out.push(point);
      }
    }
    first = low = high = last = -1;
  };
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (!point) {
      continue;
    }
    if (!valued(point)) {
      flush();
      out.push(point);
      column = Number.NaN;
      continue;
    }
    const at = Math.min(
      count - 1,
      Math.max(0, Math.floor(((point.x - from) / (to - from)) * count)),
    );
    if (at !== column) {
      flush();
      column = at;
      first = low = high = index;
    }
    if (point.y < (points[low]?.y ?? Number.POSITIVE_INFINITY)) {
      low = index;
    }
    if (point.y > (points[high]?.y ?? Number.NEGATIVE_INFINITY)) {
      high = index;
    }
    last = index;
  }
  flush();
  return out;
}
