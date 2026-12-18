// What a chart knows of its text: the font's size, how wide a label is drawn
// (measured once per text), a label's request for a place on the plot, and the
// labels placed as they asked. A label of more than one line is placed as the
// box its lines make, each line set under the one before.
import { place } from './labels.js';
import { set, show } from './svg.js';

/** @import { Box } from './labels.js' */

/**
 * A label to place: its text element, its lines where it has more than one,
 * and where it may go, in its order of preference.
 *
 * @typedef {object} LabelRequest
 * @property {SVGTextElement} label
 * @property {ReadonlyArray<SVGTextContentElement>} lines Each line's part of
 *   the label, first to last; none for a label of one line.
 * @property {Box} bounds
 * @property {Array<Box>} candidates
 */

export class TextMeasure {
  /** @type {Map<string, number>} */
  #widths = new Map();
  #fontSize = 12;

  /** The size of the picture's font, in CSS pixels. */
  get fontSize() {
    return this.#fontSize;
  }

  /** How tall a line of a label is. */
  get lineHeight() {
    return this.#fontSize * 1.2;
  }

  /**
   * Reads the font's size from the picture; the widths measured in another
   * size are forgotten.
   *
   * @param {SVGSVGElement} picture
   */
  read(picture) {
    const fontSize = Number.parseFloat(getComputedStyle(picture).fontSize) || 12;
    if (fontSize !== this.#fontSize) {
      this.#widths.clear();
    }
    this.#fontSize = fontSize;
  }

  /**
   * The width of a label as the picture's font draws it; `key` names its kind
   * and its text.
   *
   * @param {SVGTextContentElement} element
   * @param {string} key
   */
  widthOf(element, key) {
    const cached = this.#widths.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const width = element.getComputedTextLength();
    this.#widths.set(key, width);
    return width;
  }

  /**
   * A label to place, with the places it may take given its width, each as
   * tall as a line of text, or as its `lines` where it is set on more than
   * one, and as wide as the widest of them; null, and the label hidden, where
   * it has no text.
   *
   * @param {SVGTextElement} label
   * @param {string} kind
   * @param {Box} bounds
   * @param {(wide: number) => ReadonlyArray<{ x: number, y: number }>} places
   * @param {ReadonlyArray<SVGTextContentElement>} [lines]
   * @returns {LabelRequest | null}
   */
  request(label, kind, bounds, places, lines = []) {
    const value = label.textContent;
    show(label, value !== '');
    if (value === '') {
      return null;
    }
    const width =
      lines.length > 0
        ? Math.max(...lines.map((line) => this.widthOf(line, `${kind}:${line.textContent}`)))
        : this.widthOf(label, `${kind}:${value}`);
    const height = this.lineHeight * Math.max(1, lines.length);
    return {
      label,
      lines,
      bounds,
      candidates: places(width).map((at) => ({ ...at, width, height })),
    };
  }

  /**
   * Places the labels in their order, each where `place` puts it clear of the
   * boxes in `taken`, which its own box then joins.
   *
   * @param {ReadonlyArray<LabelRequest>} requests
   * @param {Array<Box>} taken
   */
  placeLabels(requests, taken) {
    for (const request of requests) {
      const box = place(request.bounds, taken, request.candidates);
      if (!box) {
        continue;
      }
      taken.push(box);
      set(request.label, 'x', box.x.toFixed(1));
      set(request.label, 'y', (box.y + this.lineHeight * 0.78).toFixed(1));
      request.lines.forEach((line, index) => {
        set(line, 'x', box.x.toFixed(1));
        set(line, 'y', (box.y + this.lineHeight * (0.78 + index)).toFixed(1));
      });
    }
  }
}
