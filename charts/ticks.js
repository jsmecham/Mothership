// Nice ticks for numbers: steps of 1, 2 or 5 times a power of ten, the values a
// person expects on an axis. A step below one is held as its inverse, so a tick
// is an integer divided by an integer and prints as 0.3, not
// 0.30000000000000004.

/**
 * @typedef {object} Step
 * @property {number} size The step, or its inverse when `inverted`.
 * @property {boolean} inverted
 */

/** Tolerance of the rounding at the ends of a domain, in steps. */
const EPSILON = 1e-9;

/**
 * @param {number} from
 * @param {number} to
 * @param {number} count
 * @returns {Step}
 */
function step(from, to, count) {
  const raw = (to - from) / Math.max(1, count);
  const exponent = Math.floor(Math.log10(raw));
  const error = raw / 10 ** exponent;
  // The thresholds are the geometric means of the neighboring factors (√50, √10, √2).
  const factor = error >= 7.071 ? 10 : error >= 3.162 ? 5 : error >= Math.SQRT2 ? 2 : 1;
  return exponent < 0
    ? { size: 10 ** -exponent / factor, inverted: true }
    : { size: factor * 10 ** exponent, inverted: false };
}

/**
 * @param {number} index
 * @param {Step} s
 */
function multiple(index, s) {
  // Adding zero turns the negative zero of a rounded index into zero.
  return (s.inverted ? index / s.size : index * s.size) + 0;
}

/**
 * @param {number} value
 * @param {Step} s
 */
function indexOf(value, s) {
  return s.inverted ? value * s.size : value / s.size;
}

/**
 * The multiples of the nice step inside `from`..`to`, ascending: about
 * `count` + 1 of them.
 *
 * @param {number} from
 * @param {number} to
 * @param {number} count
 * @returns {Array<number>}
 */
export function niceTicks(from, to, count) {
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    return [];
  }
  if (to < from) {
    return niceTicks(to, from, count);
  }
  if (to === from) {
    return [from];
  }
  const s = step(from, to, count);
  const first = Math.ceil(indexOf(from, s) - EPSILON);
  const last = Math.floor(indexOf(to, s) + EPSILON);
  const out = [];
  for (let index = first; index <= last; index += 1) {
    out.push(multiple(index, s));
  }
  return out;
}

/**
 * `from`..`to` widened to the nice ticks around it, so an axis of about
 * `count` parts starts and ends on a tick. Widening can make the step coarser,
 * so it is repeated until the ends stand on the ticks of the domain they make.
 * A domain of one value is widened by a tenth of it either way, or by one
 * around zero.
 *
 * @param {number} from
 * @param {number} to
 * @param {number} count
 * @returns {[number, number]}
 */
export function niceDomain(from, to, count) {
  if (to < from) {
    return niceDomain(to, from, count);
  }
  if (to === from) {
    const pad = from === 0 ? 1 : Math.abs(from) / 10;
    return [from - pad, to + pad];
  }
  let low = from;
  let high = to;
  // A coarser step is at least twice the one before, so this settles in a few rounds.
  for (let round = 0; round < 8; round += 1) {
    const s = step(low, high, count);
    const nextLow = multiple(Math.floor(indexOf(low, s) + EPSILON), s);
    const nextHigh = multiple(Math.ceil(indexOf(high, s) - EPSILON), s);
    if (nextLow === low && nextHigh === high) {
      break;
    }
    low = nextLow;
    high = nextHigh;
  }
  return [low, high];
}
