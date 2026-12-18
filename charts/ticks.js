// Nice ticks for numbers: steps of 1, 2, 2.5 or 5 times a power of ten, the
// values a person expects on an axis. An axis has room for so many parts, and
// its step is the one of these that fits the values into that many parts with
// the least room to spare, so a domain hugs its values: values just past −50
// take an axis from −75 or −60, not from −100. A step below one is held as its
// inverse, so a tick is an integer divided by an integer and prints as 0.3,
// not 0.30000000000000004.

/**
 * @typedef {object} Step
 * @property {number} size The step, or its inverse when `inverted`.
 * @property {boolean} inverted
 */

/** Tolerance of the rounding at the ends of a domain, in steps. */
const EPSILON = 1e-9;

/** The nice steps within a power of ten, smallest first. */
const FACTORS = [1, 2, 2.5, 5];

/** How many powers of ten above the first are tried for a step that fits. */
const DECADES = 4;

/**
 * The nice steps for `from`..`to` in `count` parts, smallest first: from the
 * power of ten below the even step up, far enough that the last fits.
 *
 * @param {number} from
 * @param {number} to
 * @param {number} count
 * @returns {Array<Step>}
 */
function steps(from, to, count) {
  const first = Math.floor(Math.log10((to - from) / Math.max(1, count))) - 1;
  /** @type {Array<Step>} */
  const out = [];
  for (let exponent = first; exponent <= first + DECADES; exponent += 1) {
    for (const factor of FACTORS) {
      // Every factor divides a power of ten, so an inverted step is an integer.
      out.push(
        exponent < 0
          ? { size: 10 ** -exponent / factor, inverted: true }
          : { size: factor * 10 ** exponent, inverted: false },
      );
    }
  }
  return out;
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
 * Whether a value is a multiple of the step.
 *
 * @param {number} value
 * @param {Step} s
 */
function on(value, s) {
  const index = indexOf(value, s);
  return Math.abs(index - Math.round(index)) < EPSILON;
}

/**
 * The multiples of a nice step inside `from`..`to`, ascending, in at most
 * `count` parts: those of the smallest step that starts and ends on the
 * domain's ends, where one does, so a domain `niceDomain` made is named from
 * end to end; else those of the smallest step that fits.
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
  const candidates = steps(from, to, count);
  /** @param {Step} s */
  const first = (s) => Math.ceil(indexOf(from, s) - EPSILON);
  /** @param {Step} s */
  const last = (s) => Math.floor(indexOf(to, s) + EPSILON);
  /** @param {Step} s */
  const fits = (s) => last(s) - first(s) <= count;
  const s =
    candidates.find((candidate) => fits(candidate) && on(from, candidate) && on(to, candidate)) ??
    candidates.find(fits) ??
    candidates.at(-1);
  if (!s) {
    return [];
  }
  const out = [];
  for (let index = first(s); index <= last(s); index += 1) {
    out.push(multiple(index, s));
  }
  return out;
}

/**
 * `from`..`to` widened to the multiples of a nice step around it, in at most
 * `count` parts: of the steps that fit, the one whose domain is narrowest, and
 * of those as narrow, the smallest, so an axis starts and ends on a tick and
 * names as many as it has room for. A domain of one value is widened by a
 * tenth of it either way, or by one around zero.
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
  /** @type {[number, number]} */
  let best = [from, to];
  let narrowest = Number.POSITIVE_INFINITY;
  for (const s of steps(from, to, count)) {
    const low = Math.floor(indexOf(from, s) + EPSILON);
    const high = Math.ceil(indexOf(to, s) - EPSILON);
    const span = multiple(high, s) - multiple(low, s);
    // Failing every step, the largest stands.
    const fits = high - low <= count;
    if (
      (fits && span < narrowest * (1 - EPSILON)) ||
      (narrowest === Number.POSITIVE_INFINITY && !fits)
    ) {
      best = [multiple(low, s), multiple(high, s)];
      if (fits) {
        narrowest = span;
      }
    }
  }
  return best;
}
