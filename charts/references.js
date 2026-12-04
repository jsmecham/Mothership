// The horizontal reference lines and bands of a plot, drawn into their group,
// and the requests of their labels for a place.
import { keyed, set, show, svg, text } from './svg.js';

/** @import { Box } from './labels.js' */
/** @import { Scale } from './scale.js' */
/** @import { Reference, ReferenceBand } from './series.js' */
/** @import { LabelRequest, TextMeasure } from './text-measure.js' */

/** The gap between a label and what it stands by, in CSS pixels. */
const GAP = 4;

/**
 * @param {Reference} reference
 * @returns {reference is ReferenceBand}
 */
function isBand(reference) {
  return 'from' in reference;
}

/**
 * Every value the references stand at: what a vertical axis has room for.
 *
 * @param {ReadonlyArray<Reference>} references
 * @returns {Array<number>}
 */
export function referenceValues(references) {
  return references.flatMap((reference) =>
    isBand(reference) ? [reference.from, reference.to] : [reference.y],
  );
}

/**
 * Draws the references across the plot, each in a group named by its id, and
 * hides one that is outside the vertical axis. A line's label asks for a place
 * on the line, at the plot's right or its left, above it or below; a band's,
 * inside the band's top.
 *
 * @param {SVGGElement} group
 * @param {ReadonlyArray<Reference>} references
 * @param {Scale} y
 * @param {Box} plot
 * @param {TextMeasure} measure
 * @returns {Array<LabelRequest>}
 */
export function drawReferences(group, references, y, plot, measure) {
  const left = plot.x;
  const right = plot.x + plot.width;
  const lowY = Math.min(y.domain[0], y.domain[1]);
  const highY = Math.max(y.domain[0], y.domain[1]);
  const tall = measure.lineHeight;
  /** @type {Array<LabelRequest>} */
  const requests = [];
  const groups = keyed(
    group,
    references.map((reference) => reference.id),
    () => {
      const one = svg('g', 'chart-reference');
      one.append(svg('rect'), svg('line'), svg('text'));
      return one;
    },
  );
  references.forEach((reference, index) => {
    const one = groups[index];
    const rect = one?.querySelector('rect');
    const line = one?.querySelector('line');
    const label = one?.querySelector('text');
    if (!one || !rect || !line || !label) {
      return;
    }
    set(one, 'data-reference', reference.id);
    text(label, reference.label);
    show(rect, isBand(reference));
    show(line, !isBand(reference));
    if (isBand(reference)) {
      const from = Math.max(lowY, Math.min(reference.from, reference.to));
      const to = Math.min(highY, Math.max(reference.from, reference.to));
      show(one, to > from);
      if (!(to > from)) {
        return;
      }
      const upper = y.position(to);
      const lower = y.position(from);
      set(rect, 'x', left);
      set(rect, 'width', right - left);
      set(rect, 'y', upper.toFixed(1));
      set(rect, 'height', Math.max(0, lower - upper).toFixed(1));
      const request = measure.request(label, 'reference', plot, (wide) => [
        { x: right - GAP - wide, y: upper + 1 },
        { x: left + GAP, y: upper + 1 },
      ]);
      if (request) {
        requests.push(request);
      }
    } else {
      const inside = reference.y >= lowY && reference.y <= highY;
      show(one, inside);
      if (!inside) {
        return;
      }
      const at = y.position(reference.y);
      set(line, 'x1', left);
      set(line, 'x2', right);
      set(line, 'y1', at.toFixed(1));
      set(line, 'y2', at.toFixed(1));
      const request = measure.request(label, 'reference', plot, (wide) => [
        { x: right - GAP - wide, y: at - tall - 1 },
        { x: right - GAP - wide, y: at + 1 },
        { x: left + GAP, y: at - tall - 1 },
        { x: left + GAP, y: at + 1 },
      ]);
      if (request) {
        requests.push(request);
      }
    }
  });
  return requests;
}
