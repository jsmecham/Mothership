// The SVG path data of a series: straight segments, steps, a smooth curve, and
// the area under any of them. Positions are rounded to a tenth of a unit. A
// point whose `y` is not finite is a gap: the pen lifts there and comes down at
// the next point. The line and the steps can continue a path already drawn, so
// a point appended to a series costs its own segment and not the path again; a
// curve is drawn whole, since a point appended bends the segment before it.

/** @import { Point, Shape } from './series.js' */

/** @typedef {(value: number) => number} Position */

/**
 * A point's position on the plot.
 *
 * @typedef {object} At
 * @property {number} x
 * @property {number} y
 */

/**
 * A position as path data: a tenth of a unit, and no negative zero.
 *
 * @param {number} position
 */
export function coordinate(position) {
  return String(Math.round(position * 10) / 10 + 0);
}

/**
 * @param {ReadonlyArray<Point>} points
 * @param {Position} x
 * @param {Position} y
 * @param {number} start
 * @param {boolean} step
 */
function build(points, x, y, start, step) {
  let d = '';
  let down = start > 0 && Number.isFinite(points[start - 1]?.y);
  for (let index = Math.max(0, start); index < points.length; index += 1) {
    const point = points[index];
    if (!point) {
      continue;
    }
    if (!Number.isFinite(point.y)) {
      down = false;
      continue;
    }
    const px = coordinate(x(point.x));
    const py = coordinate(y(point.y));
    if (!down) {
      d += `M${px},${py}`;
    } else if (step) {
      d += `H${px}V${py}`;
    } else {
      d += `L${px},${py}`;
    }
    down = true;
  }
  return d;
}

/**
 * The slope of a monotone curve at the middle of three points: zero where the
 * two segments either side of it turn, else no steeper than either of them, so
 * the curve never passes beyond the values either side of it (Fritsch and
 * Carlson's condition, as Steffen's method meets it).
 *
 * @param {At} before
 * @param {At} at
 * @param {At} after
 */
function middleSlope(before, at, after) {
  const left = at.x - before.x;
  const right = after.x - at.x;
  const into = left === 0 ? 0 : (at.y - before.y) / left;
  const out = right === 0 ? 0 : (after.y - at.y) / right;
  if (into === 0 || out === 0 || Math.sign(into) !== Math.sign(out)) {
    return 0;
  }
  const weighted = (into * right + out * left) / (left + right);
  return Math.sign(into) * Math.min(Math.abs(into), Math.abs(out), Math.abs(weighted) / 2);
}

/**
 * The slope at a run's end: the one its segment needs to meet the slope at its
 * other end.
 *
 * @param {At} from
 * @param {At} to
 * @param {number} slope
 */
function endSlope(from, to, slope) {
  const across = to.x - from.x;
  return across === 0 ? slope : ((3 * (to.y - from.y)) / across - slope) / 2;
}

/**
 * A run of positions as a monotone cubic curve through each of them.
 *
 * @param {ReadonlyArray<At>} run
 */
function curve(run) {
  const first = run[0];
  if (!first) {
    return '';
  }
  let d = `M${coordinate(first.x)},${coordinate(first.y)}`;
  if (run.length === 1) {
    return d;
  }
  const slopes = run.map((at, index) => {
    const before = run[index - 1];
    const after = run[index + 1];
    return before && after ? middleSlope(before, at, after) : 0;
  });
  const last = run.length - 1;
  const second = run[1];
  const penultimate = run[last - 1];
  const end = run[last];
  if (run.length === 2 && second) {
    const straight = second.x === first.x ? 0 : (second.y - first.y) / (second.x - first.x);
    slopes[0] = straight;
    slopes[1] = straight;
  } else if (second && penultimate && end) {
    slopes[0] = endSlope(first, second, slopes[1] ?? 0);
    slopes[last] = endSlope(penultimate, end, slopes[last - 1] ?? 0);
  }
  for (let index = 1; index <= last; index += 1) {
    const from = run[index - 1];
    const to = run[index];
    if (!from || !to) {
      continue;
    }
    const third = (to.x - from.x) / 3;
    const c = coordinate;
    d += `C${c(from.x + third)},${c(from.y + third * (slopes[index - 1] ?? 0))},${c(
      to.x - third,
    )},${c(to.y - third * (slopes[index] ?? 0))},${c(to.x)},${c(to.y)}`;
  }
  return d;
}

/**
 * A smooth curve through every point: a monotone cubic, which passes through
 * each point and, between two, never beyond the higher or below the lower of
 * them, so it shows no value the series did not reach on its way from one to
 * the next.
 *
 * @param {ReadonlyArray<Point>} points
 * @param {Position} x
 * @param {Position} y
 */
export function smoothPath(points, x, y) {
  let d = '';
  /** @type {Array<At>} */
  let run = [];
  for (const point of points) {
    if (Number.isFinite(point.y)) {
      run.push({ x: x(point.x), y: y(point.y) });
    } else {
      d += curve(run);
      run = [];
    }
  }
  return d + curve(run);
}

/**
 * The path of a series of the given shape.
 *
 * @param {Shape} shape
 * @param {ReadonlyArray<Point>} points
 * @param {Position} x
 * @param {Position} y
 * @param {number} [start]
 */
export function shapePath(shape, points, x, y, start = 0) {
  if (shape === 'smooth') {
    return smoothPath(points, x, y);
  }
  return build(points, x, y, start, shape === 'step');
}

/**
 * The closed region between the line (or the steps, or the curve) and the
 * horizontal at `baseline`, one region per run of points between gaps.
 *
 * @param {ReadonlyArray<Point>} points
 * @param {Position} x
 * @param {Position} y
 * @param {number} baseline
 * @param {Shape} [shape]
 */
export function areaPath(points, x, y, baseline, shape = 'line') {
  const base = coordinate(y(baseline));
  let d = '';
  /** @type {Array<Point>} */
  let run = [];
  const close = () => {
    const first = run[0];
    if (first) {
      d += `${shapePath(shape, run, x, y)}V${base}H${coordinate(x(first.x))}Z`;
    }
    run = [];
  };
  for (const point of points) {
    if (Number.isFinite(point.y)) {
      run.push(point);
    } else {
      close();
    }
  }
  close();
  return d;
}
