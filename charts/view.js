// The view of a horizontal axis a person moves: the part of an extent the axis
// shows, as wide as the page made it, and how a scroller's position stands for
// where it is. The view is the axis' two ends as they were given, the higher
// first for an axis that runs backwards; its start is the extent's end on the
// side of its first end, and its end the other.

import { nearestIndex } from './nearest.js';

/** @import { Domain, Point } from './series.js' */

/**
 * Where the first end of a view may be: `start` with the view at the start of
 * its extent, `end` with it at the end.
 *
 * @typedef {object} Travel
 * @property {number} start
 * @property {number} end
 */

/**
 * How a scroller's position stands for a view: the view's first end where the
 * scroller is at its left, and the pixels the scroller moves for one unit of
 * the axis, negative for an axis that runs backwards.
 *
 * @typedef {object} Track
 * @property {number} origin
 * @property {number} scale
 */

/**
 * Whether a view is at the start of its extent, and whether at its end.
 *
 * @typedef {object} ViewEnds
 * @property {boolean} atStart
 * @property {boolean} atEnd
 */

/** How near an end of its track, in pixels, a scroller counts as at it. */
const NEAR = 0.5;

/**
 * A value held between two others, whichever of them is the higher.
 *
 * @param {number} value
 * @param {number} one
 * @param {number} other
 */
const between = (value, one, other) =>
  Math.min(Math.max(one, other), Math.max(Math.min(one, other), value));

/**
 * The view with its first end at `first`, as wide as it was.
 *
 * @param {Domain} view
 * @param {number} first
 * @returns {Domain}
 */
export function viewFrom(view, first) {
  return [first, first + (view[1] - view[0])];
}

/**
 * Where a view's first end may be inside an extent, whichever way round the
 * extent is given. A view that reaches beyond the extent stays where it is:
 * its travel reaches as far as it does.
 *
 * @param {Domain} view
 * @param {Domain} extent
 * @returns {Travel}
 */
export function travel(view, extent) {
  const span = Math.abs(view[1] - view[0]);
  const low = Math.min(extent[0], extent[1], view[0], view[1]);
  const high = Math.max(extent[0], extent[1], view[0], view[1]);
  return view[1] < view[0] ? { start: high, end: low + span } : { start: low, end: high - span };
}

/**
 * Whether a view is at the start of an extent, and whether at its end: its
 * first end at or beyond the extent's on that side, and its second at or beyond
 * the extent's on the other.
 *
 * @param {Domain} view
 * @param {Domain} extent
 * @returns {ViewEnds}
 */
export function viewEnds(view, extent) {
  const low = Math.min(extent[0], extent[1]);
  const high = Math.max(extent[0], extent[1]);
  return view[1] < view[0]
    ? { atStart: view[0] >= high, atEnd: view[1] <= low }
    : { atStart: view[0] <= low, atEnd: view[1] >= high };
}

/**
 * The track of a view drawn `plot` pixels wide: the scroller moves as far as
 * the picture does, a pixel for a pixel, unless the travel would then be longer
 * than `limit` pixels, the longest a scroller is trusted with, where it moves
 * less than the picture.
 *
 * @param {Domain} view
 * @param {Travel} along
 * @param {number} plot
 * @param {number} limit
 * @returns {Track}
 */
export function track(view, along, plot, limit) {
  const natural = plot / (view[1] - view[0]);
  const length = (along.end - along.start) * natural;
  return {
    origin: along.start,
    scale: length > limit ? limit / (along.end - along.start) : natural,
  };
}

/**
 * How far from its left a scroller is where the view's first end is at
 * `first`, in pixels.
 *
 * @param {Track} on
 * @param {number} first
 */
export function offsetAt(on, first) {
  return (first - on.origin) * on.scale;
}

/**
 * The view where a scroller `length` pixels long is `offset` pixels from its
 * left: at the end of its travel at the scroller's end, at the track's origin
 * at its start, and never outside its travel, wherever the scroller is drawn
 * beyond its ends.
 *
 * @param {Domain} view
 * @param {Travel} along
 * @param {Track} on
 * @param {number} offset
 * @param {number} length
 * @returns {Domain}
 */
export function viewAt(view, along, on, offset, length) {
  if (offset >= length - NEAR) {
    return viewFrom(view, along.end);
  }
  const first = offset <= NEAR ? on.origin : on.origin + offset / on.scale;
  return viewFrom(view, between(first, along.start, along.end));
}

/**
 * The view moved so that it shows `value`. A value at an `edge` of the data,
 * the first of its positions (-1) or the last (1), takes the view to the start
 * or the end of its travel where the value is seen from there; any other, and
 * one that is not, moves the view the least that shows it, inside its travel.
 *
 * @param {Domain} view
 * @param {Travel} along
 * @param {number} value
 * @param {-1 | 0 | 1} [edge]
 * @returns {Domain}
 */
export function revealed(view, along, value, edge = 0) {
  if (edge !== 0) {
    const outer = viewFrom(view, edge < 0 ? along.start : along.end);
    if (value >= Math.min(outer[0], outer[1]) && value <= Math.max(outer[0], outer[1])) {
      return outer;
    }
  }
  const low = Math.min(view[0], view[1]);
  const high = Math.max(view[0], view[1]);
  const shift = value < low ? value - low : Math.max(0, value - high);
  return viewFrom(view, between(view[0] + shift, along.start, along.end));
}

/**
 * Where a crosshair first goes in a view, among `values` that run as the axis
 * does: the index of the value inside the view nearest its second end, and of
 * the nearest to that end where none is inside; -1 where there is no value.
 *
 * @param {ReadonlyArray<number>} values
 * @param {Domain} view
 * @returns {number}
 */
export function entryIndex(values, view) {
  const low = Math.min(view[0], view[1]);
  const high = Math.max(view[0], view[1]);
  const nearest = nearestIndex(values, view[1]);
  const before = values[nearest - 1];
  const beyond = (values[nearest] ?? low) < low || (values[nearest] ?? high) > high;
  return beyond && before !== undefined && before >= low && before <= high ? nearest - 1 : nearest;
}

/**
 * The first index of `points` at which `passed` holds, where it holds from one
 * point on; their length where it holds for none.
 *
 * @param {ReadonlyArray<Point>} points
 * @param {(x: number) => boolean} passed
 */
function firstIndex(points, passed) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (passed(points[middle]?.x ?? Number.NaN)) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  return low;
}

/**
 * The points a line through `points` needs where only the view is drawn: those
 * inside it and `beyond` more on either side, so the line enters and leaves the
 * view as it does through them all, a curve included. The points ascend or
 * descend in `x`; where none would be dropped they are returned as they are.
 *
 * @param {ReadonlyArray<Point>} points
 * @param {Domain} view
 * @param {number} [beyond]
 * @returns {ReadonlyArray<Point>}
 */
export function pointsInView(points, view, beyond = 2) {
  const low = Math.min(view[0], view[1]);
  const high = Math.max(view[0], view[1]);
  const descending = (points[0]?.x ?? 0) > (points.at(-1)?.x ?? 0);
  const entered = firstIndex(points, descending ? (x) => x <= high : (x) => x >= low);
  const left = firstIndex(points, descending ? (x) => x < low : (x) => x > high);
  const from = Math.max(0, entered - beyond);
  const to = Math.min(points.length, left + beyond);
  return from === 0 && to === points.length ? points : points.slice(from, to);
}
