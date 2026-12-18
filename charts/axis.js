// The axes of a plot: how many ticks each has room for, the gutter of the
// vertical axis' labels, those labels with the grid across the plot, the
// horizontal axis' labels, inside the picture and apart, and the clip of what
// is drawn on the plot.
import { pool, set, show, svg, text } from './svg.js';

/** @import { Box } from './labels.js' */
/** @import { Scale } from './scale.js' */
/** @import { Format } from './series.js' */
/** @import { TextMeasure } from './text-measure.js' */

/** The gap between a label and what it stands by, or the label before it, in CSS pixels. */
const GAP = 8;

/**
 * How many parts a vertical axis from `top` to `bottom` has room for, with two
 * and a half times the font's size between its labels, so each stands a
 * label's height clear of the next: two to eight.
 *
 * @param {number} top
 * @param {number} bottom
 * @param {number} font
 */
export function tickCountY(top, bottom, font) {
  return Math.min(8, Math.max(2, Math.floor((bottom - top) / (font * 2.5))));
}

/**
 * How many parts a horizontal axis from `left` to `right` has room for: two to
 * ten.
 *
 * @param {number} left
 * @param {number} right
 * @param {number} font
 */
export function tickCountX(left, right, font) {
  return Math.min(10, Math.max(2, Math.floor((right - left) / (font * 7))));
}

/**
 * The plot's left edge: the gutter of the vertical axis' labels is as wide as
 * the text `reserve` that `measureY` draws, whatever the labels are, and the
 * gap beside it.
 *
 * @param {SVGTextElement} measureY
 * @param {string} reserve
 * @param {TextMeasure} measure
 */
export function gutter(measureY, reserve, measure) {
  text(measureY, reserve);
  return Math.ceil(measure.widthOf(measureY, `y:${reserve}`)) + GAP;
}

/**
 * Draws the vertical axis: a label at each tick, in the gutter left of the
 * plot, and a line of the grid across the plot from `left` to `right`.
 *
 * @param {{ axisY: SVGGElement, grid: SVGGElement }} groups
 * @param {ReadonlyArray<number>} ticks
 * @param {Scale} y
 * @param {Format} format
 * @param {number} left
 * @param {number} right
 * @param {number} font
 */
export function drawAxisY(groups, ticks, y, format, left, right, font) {
  const labels = pool(groups.axisY, ticks.length, () => svg('text'));
  const lines = pool(groups.grid, ticks.length, () => svg('line'));
  ticks.forEach((tick, index) => {
    const at = y.position(tick);
    const label = labels[index];
    const line = lines[index];
    if (label) {
      text(label, format(tick));
      set(label, 'x', left - GAP);
      set(label, 'y', (at + font * 0.35).toFixed(1));
    }
    if (line) {
      set(line, 'x1', left);
      set(line, 'x2', right);
      set(line, 'y1', at.toFixed(1));
      set(line, 'y2', at.toFixed(1));
    }
  });
}

/**
 * A label of the horizontal axis: its text, and where it stands across the
 * picture.
 *
 * @typedef {object} AxisLabel
 * @property {string} value
 * @property {number} at
 */

/**
 * Draws the horizontal axis' labels, given from the picture's left to its
 * right, each centred under its place below the plot. A label stays inside the
 * picture, the first and the last moved inward where they would leave it, and
 * gives way to the one before it.
 *
 * @param {SVGGElement} axis
 * @param {ReadonlyArray<AxisLabel>} labels
 * @param {number} width
 * @param {number} bottom
 * @param {number} font
 * @param {TextMeasure} measure
 */
export function drawAxisX(axis, labels, width, bottom, font, measure) {
  const elements = pool(axis, labels.length, () => svg('text'));
  let edge = Number.NEGATIVE_INFINITY;
  labels.forEach(({ value, at }, index) => {
    const label = elements[index];
    if (!label) {
      return;
    }
    text(label, value);
    const half = measure.widthOf(label, `x:${value}`) / 2;
    const centre = Math.min(width - half, Math.max(half, at));
    const fits = centre - half >= edge;
    show(label, fits);
    if (!fits) {
      return;
    }
    edge = centre + half + GAP;
    set(label, 'x', centre.toFixed(1));
    set(label, 'y', (bottom + font * 1.5).toFixed(1));
  });
}

/**
 * Clips what is drawn on the plot to the plot and two pixels above and below
 * it, so that a line along its top or its bottom is drawn whole.
 *
 * @param {SVGRectElement} clip
 * @param {Box} plot
 */
export function clipPlot(clip, plot) {
  set(clip, 'x', plot.x);
  set(clip, 'y', plot.y - 2);
  set(clip, 'width', plot.width);
  set(clip, 'height', plot.height + 4);
}
