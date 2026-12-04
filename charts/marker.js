// Marker shapes, as path data: what tells one series from another where color
// does not.
import { coordinate } from './path.js';

/** @import { MarkerShape } from './series.js' */

/**
 * Every shape, in the order the series take them.
 *
 * @type {ReadonlyArray<MarkerShape>}
 */
export const MARKER_SHAPES = ['circle', 'square', 'diamond', 'triangle', 'triangle-down', 'plus'];

/**
 * The shape of the series in position `ordinal`, counted from one; the shapes
 * repeat after six.
 *
 * @param {number} ordinal
 * @returns {MarkerShape}
 */
export function markerShape(ordinal) {
  return MARKER_SHAPES[(Math.max(1, Math.trunc(ordinal)) - 1) % MARKER_SHAPES.length] ?? 'circle';
}

/**
 * A closed shape centred on (`cx`, `cy`) that fits a square of side `size`.
 *
 * @param {MarkerShape} shape
 * @param {number} cx
 * @param {number} cy
 * @param {number} size
 * @returns {string}
 */
export function markerPath(shape, cx, cy, size) {
  const r = size / 2;
  const c = coordinate;
  /** @param {ReadonlyArray<readonly [number, number]>} corners */
  const polygon = (corners) =>
    `${corners.map(([px, py], index) => `${index === 0 ? 'M' : 'L'}${c(px)},${c(py)}`).join('')}Z`;
  switch (shape) {
    case 'circle':
      return `M${c(cx - r)},${c(cy)}A${c(r)},${c(r)},0,1,0,${c(cx + r)},${c(cy)}A${c(r)},${c(r)},0,1,0,${c(cx - r)},${c(cy)}Z`;
    case 'square':
      return polygon([
        [cx - r, cy - r],
        [cx + r, cy - r],
        [cx + r, cy + r],
        [cx - r, cy + r],
      ]);
    case 'diamond':
      return polygon([
        [cx, cy - r],
        [cx + r, cy],
        [cx, cy + r],
        [cx - r, cy],
      ]);
    case 'triangle':
      return polygon([
        [cx, cy - r],
        [cx + r, cy + r],
        [cx - r, cy + r],
      ]);
    case 'triangle-down':
      return polygon([
        [cx - r, cy - r],
        [cx + r, cy - r],
        [cx, cy + r],
      ]);
    case 'plus': {
      // Arms a third of the size wide.
      const a = size / 6;
      return polygon([
        [cx - a, cy - r],
        [cx + a, cy - r],
        [cx + a, cy - a],
        [cx + r, cy - a],
        [cx + r, cy + a],
        [cx + a, cy + a],
        [cx + a, cy + r],
        [cx - a, cy + r],
        [cx - a, cy + a],
        [cx - r, cy + a],
        [cx - r, cy - a],
        [cx - a, cy - a],
      ]);
    }
  }
}
