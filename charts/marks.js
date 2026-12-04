// The marks of a plot: a shape at a point, each in a group named by its id,
// with its label's request for a place around it.
import { markerPath } from './marker.js';
import { keyed, set, show, svg, text } from './svg.js';

/** @import { Box } from './labels.js' */
/** @import { MarkerShape } from './series.js' */
/** @import { LabelRequest, TextMeasure } from './text-measure.js' */

/**
 * The square a marker of `side` takes at a point: what a label keeps clear of.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} side
 * @returns {Box}
 */
export function square(x, y, side) {
  return { x: x - side / 2, y: y - side / 2, width: side, height: side };
}

/**
 * What a mark is drawn as at its point, and the places its label may take
 * given its width.
 *
 * @typedef {object} MarkPlace
 * @property {number} x
 * @property {number} y
 * @property {MarkerShape} shape
 * @property {number} side
 * @property {(wide: number) => ReadonlyArray<{ x: number, y: number }>} places
 */

/**
 * A kind of mark: its group's class, the attribute that names it, and its
 * labels' kind.
 *
 * @typedef {object} MarkKind
 * @property {string} className
 * @property {string} attribute
 * @property {string} label
 */

/**
 * Draws the marks into their group: each a group of its shape and its label
 * (none where the mark's `drawLabel` is false), hidden where `where` gives it
 * no place. Each shape's square is added to `taken`; the labels' requests are
 * returned in the marks' order.
 *
 * @template {{ id: string, label: string, drawLabel?: boolean }} M
 * @param {SVGGElement} group
 * @param {MarkKind} kind
 * @param {ReadonlyArray<M>} marks
 * @param {(mark: M) => MarkPlace | null} where
 * @param {Array<Box>} taken
 * @param {Box} plot
 * @param {TextMeasure} measure
 * @returns {Array<LabelRequest>}
 */
export function drawMarks(group, kind, marks, where, taken, plot, measure) {
  /** @type {Array<LabelRequest>} */
  const requests = [];
  const groups = keyed(
    group,
    marks.map((mark) => mark.id),
    () => {
      const one = svg('g', kind.className);
      one.append(svg('path', 'chart-marker'), svg('text'));
      return one;
    },
  );
  marks.forEach((mark, index) => {
    const one = groups[index];
    const shape = one?.querySelector('path');
    const label = one?.querySelector('text');
    if (!one || !shape || !label) {
      return;
    }
    set(one, kind.attribute, mark.id);
    text(label, mark.drawLabel === false ? '' : mark.label);
    const place = where(mark);
    show(one, place !== null);
    if (!place) {
      return;
    }
    set(shape, 'd', markerPath(place.shape, place.x, place.y, place.side));
    taken.push(square(place.x, place.y, place.side));
    const request = measure.request(label, kind.label, plot, place.places);
    if (request) {
      requests.push(request);
    }
  });
  return requests;
}
