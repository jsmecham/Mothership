// A band scale: the horizontal axis of categories, each with a band of the
// range to itself, and where the marks of several series sit inside one band.

/**
 * @typedef {object} BandScale
 * @property {number} count
 * @property {number} step How far one band's start is from the next.
 * @property {number} width How wide a band is: the step less the padding
 *   between two bands.
 * @property {(index: number) => number} centre The middle of the band of the
 *   category at `index`.
 * @property {(position: number) => number} index The category whose step holds
 *   `position`; the first or the last beyond the range.
 */

/**
 * `count` bands across `from`..`to`, each `padding` of a step apart from the
 * next (0 for bands that touch, below 1), with half that gap before the first
 * and after the last.
 *
 * @param {number} count
 * @param {number} from
 * @param {number} to
 * @param {number} [padding]
 * @returns {BandScale}
 */
export function bandScale(count, from, to, padding = 0.2) {
  const bands = Math.max(0, Math.floor(count));
  const step = bands === 0 ? 0 : (to - from) / bands;
  const width = step * (1 - Math.min(Math.max(padding, 0), 0.95));
  return {
    count: bands,
    step,
    width,
    centre: (index) => from + step * (index + 0.5),
    index: (position) =>
      step === 0 ? -1 : Math.min(bands - 1, Math.max(0, Math.floor((position - from) / step))),
  };
}

/**
 * Where each of `count` marks sits inside one band, side by side: the offset
 * of each mark's centre from the band's centre, and the width of each, none
 * wider than `widest`. In a band wider than the marks need they stay together,
 * a quarter of the widest mark apart.
 *
 * @param {number} count
 * @param {number} band
 * @param {number} widest
 * @returns {{ width: number, offsets: Array<number> }}
 */
export function slots(count, band, widest) {
  const marks = Math.max(1, Math.floor(count));
  const slot = Math.min(band / marks, widest * 1.25);
  const width = Math.min(slot * 0.9, widest);
  return {
    width,
    offsets: Array.from({ length: marks }, (_, index) => (index - (marks - 1) / 2) * slot),
  };
}
