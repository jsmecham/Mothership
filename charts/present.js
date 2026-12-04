// The present moment on a horizontal axis, and how a chart draws it: a line
// across the plot at that moment, or a tint over the part of the plot still to
// come with a hairline at its edge.

/** @import { Domain } from './series.js' */

/**
 * How the present moment is drawn: a line at it, or a tint over what is still
 * to come.
 *
 * @typedef {'line' | 'tint'} NowShape
 */

/**
 * The shape an attribute's value names; a line for any other value and for
 * none.
 *
 * @param {string | null} value
 * @returns {NowShape}
 */
export const nowShape = (value) => (value === 'tint' ? 'tint' : 'line');

/**
 * The part of the plot still to come at `now`: from its position to that of
 * the domain's end in the direction time runs (the domain's second end, as it
 * was given), as the positions from the picture's left to its right. Null
 * where `now` is outside the domain.
 *
 * @param {number} now
 * @param {Domain} domain
 * @param {(value: number) => number} position
 * @returns {{ start: number, end: number } | null}
 */
export function stillToCome(now, domain, position) {
  const low = Math.min(domain[0], domain[1]);
  const high = Math.max(domain[0], domain[1]);
  if (!(now >= low && now <= high)) {
    return null;
  }
  const at = position(now);
  const end = position(domain[1]);
  return { start: Math.min(at, end), end: Math.max(at, end) };
}
