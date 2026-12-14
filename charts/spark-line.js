// `<spark-line>`: a small line of one series, with no axes, that sits in a line
// of text or a table cell. It is drawn as an SVG in the light DOM and styled by
// `styles/charts.css`; its `label` attribute names it for a person who cannot
// see it, and without one it is hidden from them as decoration. The values come
// from the `values` attribute (numbers apart by spaces or commas, at equal
// steps, with a gap where one of them is no number) or the `points` property;
// the line and the area break at a gap, as a line chart's do. `shape` is `step`
// or `smooth` for steps or a smooth curve in place of straight segments; `area`
// fills the region beneath the line; `reference` is a value a line is drawn
// across at, such as zero, which the line's height then always has room for;
// `appendPoints` adds points, and every change is drawn once, in the next
// animation frame.
import { downsample } from './downsample.js';
import { extent } from './extent.js';
import { valued } from './gap.js';
import { areaPath, shapePath } from './path.js';
import { linearScale } from './scale.js';
import { frames, set, show, svg, text } from './svg.js';

/** @import { Domain, Point } from './series.js' */

/** The radius of the dot at the line's end, in CSS pixels; the line keeps clear of the edges by it. */
const DOT = 2.5;

export class SparkLine extends HTMLElement {
  static observedAttributes = ['values', 'label', 'shape', 'area', 'reference'];

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'spark-line') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  /** @type {Array<Point> | null} */
  #points = null;
  /** @type {Domain | null} */
  #domainY = null;
  /** @type {SVGSVGElement | null} */
  #svg = null;
  /** @type {ResizeObserver | null} */
  #observer = null;
  #frames = frames(() => this.#draw());

  /**
   * The points drawn: those set or appended, or else the `values` attribute's.
   *
   * @returns {ReadonlyArray<Point>}
   */
  get points() {
    if (this.#points) {
      return this.#points;
    }
    return (this.getAttribute('values') ?? '')
      .split(/[\s,]+/)
      .filter((value) => value !== '')
      .map((value, x) => ({ x, y: Number(value) }));
  }

  set points(value) {
    this.#points = [...value];
    this.#frames.request();
  }

  /** The vertical ends; null for what the points span. */
  get domainY() {
    return this.#domainY;
  }

  set domainY(value) {
    this.#domainY = value;
    this.#frames.request();
  }

  /**
   * Adds points to the end of the line.
   *
   * @param {...Point} points
   */
  appendPoints(...points) {
    this.#points = [...this.points, ...points];
    this.#frames.request();
  }

  connectedCallback() {
    if (!this.#svg) {
      this.#svg = svg('svg', 'chart');
      this.#svg.append(
        svg('title'),
        svg('line', 'chart-zero'),
        svg('path', 'chart-area'),
        svg('path', 'chart-line'),
        svg('circle', 'chart-marker'),
      );
      this.append(this.#svg);
    }
    this.#observer = new ResizeObserver(() => this.#frames.request());
    this.#observer.observe(this.#svg);
    this.#frames.request();
  }

  disconnectedCallback() {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#frames.cancel();
  }

  /**
   * An attribute was written: the line is drawn again, unless it was written
   * as it was.
   *
   * @param {string} name
   * @param {string | null} before
   * @param {string | null} value
   */
  attributeChangedCallback(name, before, value) {
    if (value !== before) {
      this.#frames.request();
    }
  }

  #draw() {
    const root = this.#svg;
    if (!root?.isConnected) {
      return;
    }
    const label = this.getAttribute('label');
    const title = root.querySelector('title');
    if (title) {
      text(title, label ?? '');
    }
    set(root, 'role', label === null ? null : 'img');
    set(root, 'aria-label', label);
    set(root, 'aria-hidden', label === null ? 'true' : null);
    const box = root.getBoundingClientRect();
    const width = Math.round(box.width);
    const height = Math.round(box.height);
    if (width <= 0 || height <= 0) {
      return;
    }
    set(root, 'viewBox', `0 0 ${width} ${height}`);
    const [area, line] = root.querySelectorAll('path');
    const dot = root.querySelector('circle');
    if (!area || !line || !dot) {
      return;
    }
    const points = this.points;
    const domainX = extent(points.map((point) => point.x)) ?? [0, 1];
    const given = this.getAttribute('reference');
    const reference = given === null || given.trim() === '' ? Number.NaN : Number(given);
    const domainY = this.#domainY ??
      extent([...points.map((point) => point.y), reference]) ?? [0, 1];
    const x = linearScale(domainX, [DOT, width - DOT]);
    const y = linearScale(domainY, [height - DOT, DOT]);
    const across = root.querySelector('line');
    if (across) {
      const inside =
        Number.isFinite(reference) &&
        reference >= Math.min(domainY[0], domainY[1]) &&
        reference <= Math.max(domainY[0], domainY[1]);
      show(across, inside);
      set(across, 'x1', 0);
      set(across, 'x2', width);
      set(across, 'y1', inside ? y.position(reference).toFixed(1) : null);
      set(across, 'y2', inside ? y.position(reference).toFixed(1) : null);
    }
    const named = this.getAttribute('shape');
    const shape = named === 'step' || named === 'smooth' ? named : 'line';
    const sampled = downsample(points, width, domainX[0], domainX[1]);
    set(line, 'd', shapePath(shape, sampled, x.position, y.position));
    set(
      area,
      'd',
      this.hasAttribute('area')
        ? areaPath(sampled, x.position, y.position, Math.min(domainY[0], domainY[1]), shape)
        : null,
    );
    const last = points.findLast(valued);
    show(dot, last !== undefined);
    if (!last) {
      return;
    }
    set(dot, 'cx', x.position(last.x).toFixed(1));
    set(dot, 'cy', y.position(last.y).toFixed(1));
    set(dot, 'r', DOT);
  }
}
