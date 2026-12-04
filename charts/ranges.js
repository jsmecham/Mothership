// The shaded ranges of a plot's horizontal axis, drawn into their group, and
// the requests of their labels for a place.
import { keyed, set, show, svg, text } from './svg.js';

/** @import { Box } from './labels.js' */
/** @import { Scale } from './scale.js' */
/** @import { Range } from './series.js' */
/** @import { LabelRequest, TextMeasure } from './text-measure.js' */

/** The gap between a label and the edge it stands by, in CSS pixels. */
const GAP = 8;

/**
 * Draws the ranges on the plot, each in a group named by its id and carrying
 * its emphasis, as the part of it inside the horizontal axis, down the whole
 * plot or, with a low or a high, as far as the vertical axis puts them; a range
 * outside the axis is hidden. A label asks for a place inside the range's top,
 * starting or ending with it, where the rectangle holds it; else along the
 * same edge on the outside, and then along the bottom edge on the outside.
 *
 * @param {SVGGElement} group
 * @param {ReadonlyArray<Range>} ranges
 * @param {Scale} x
 * @param {Scale} y
 * @param {Box} plot
 * @param {TextMeasure} measure
 * @returns {Array<LabelRequest>}
 */
export function drawRanges(group, ranges, x, y, plot, measure) {
  const lowX = Math.min(x.domain[0], x.domain[1]);
  const highX = Math.max(x.domain[0], x.domain[1]);
  const plotBottom = plot.y + plot.height;
  /** @param {number} position */
  const inPlot = (position) => Math.min(plotBottom, Math.max(plot.y, position));
  /** @type {Array<LabelRequest>} */
  const requests = [];
  const groups = keyed(
    group,
    ranges.map((range) => range.id),
    () => {
      const one = svg('g', 'chart-range');
      one.append(svg('rect'), svg('text'));
      return one;
    },
  );
  // Every range is named before any label is measured, so that no range is
  // styled, even for a moment, as another or as none.
  ranges.forEach((range, index) => {
    const one = groups[index];
    if (!one) {
      return;
    }
    set(one, 'data-range', range.id);
    set(one, 'data-emphasis', range.emphasis ?? null);
  });
  ranges.forEach((range, index) => {
    const one = groups[index];
    const rect = one?.querySelector('rect');
    const label = one?.querySelector('text');
    if (!one || !rect || !label) {
      return;
    }
    text(label, range.label);
    const from = Math.min(range.from, range.to);
    const to = Math.max(range.from, range.to);
    // The part of the range inside the axis, from the picture's left to its right.
    const first = x.position(Math.max(lowX, from));
    const other = x.position(Math.min(highX, to));
    const start = Math.min(first, other);
    const end = Math.max(first, other);
    const upper = range.high === undefined ? plot.y : inPlot(y.position(range.high));
    const lower = range.low === undefined ? plotBottom : inPlot(y.position(range.low));
    const rangeTop = Math.min(upper, lower);
    const rangeBottom = Math.max(upper, lower);
    const shown = to > lowX && from < highX && end > start && rangeBottom > rangeTop;
    show(one, shown);
    if (!shown) {
      return;
    }
    set(rect, 'x', start.toFixed(1));
    set(rect, 'y', rangeTop.toFixed(1));
    set(rect, 'width', (end - start).toFixed(1));
    set(rect, 'height', (rangeBottom - rangeTop).toFixed(1));
    const tall = measure.lineHeight;
    const request = measure.request(label, 'range', plot, (wide) => {
      const holds = rangeBottom - rangeTop >= tall + 2 && end - start >= wide + GAP;
      return [
        ...(holds
          ? [
              { x: start + GAP / 2, y: rangeTop + 1 },
              { x: end - GAP / 2 - wide, y: rangeTop + 1 },
            ]
          : []),
        { x: start, y: rangeTop - tall - 1 },
        { x: end - wide, y: rangeTop - tall - 1 },
        { x: start, y: rangeBottom + 1 },
        { x: end - wide, y: rangeBottom + 1 },
      ];
    });
    if (request) {
      requests.push(request);
    }
  });
  return requests;
}
