// What `<line-chart>`, `<category-chart>` and `<distribution-chart>` share as
// elements: the picture, made once inside the element and named by `label` and
// `description`; its size, read as it changes, and one drawing per animation
// frame in that size; the page's table and CSV of the data; and the crosshair,
// moved by the pointer or the keyboard (the arrow keys by one position, Page Up
// and Page Down by a tenth, Home and End; Escape puts it away), read into the
// status element and told to the page; and a `draw` event after each drawing,
// in the frame it was drawn in. A chart says where a crosshair that is
// away first goes, and hears of each position a key moved it to. A chart gives its picture's parts, its
// drawing, its positions, how each reads, and its data's table and CSV, by
// overriding the methods here that do nothing of their own. A chart whose data
// grows tells its table which rows changed, and gives its rows and its CSV's
// records from one of them on.
import { moveCursor } from './cursor.js';
import { DataTable } from './data-table.js';
import { frames, set, text } from './svg.js';
import { TextMeasure } from './text-measure.js';

/** @import { Picture } from './picture.js' */

/**
 * Where a picture is drawn: its size, its font's, and the plot's top and
 * bottom, in CSS pixels.
 *
 * @typedef {object} Frame
 * @property {number} width
 * @property {number} height
 * @property {number} font
 * @property {number} top
 * @property {number} bottom
 */

/**
 * @template {Picture} P
 * @template Position
 */
export class ChartElement extends HTMLElement {
  /**
   * The picture's parts, made as the element first enters the document.
   *
   * @protected
   * @type {P | null}
   */
  parts = null;
  /** @protected */
  frames = frames(() => this.#draw());
  /** @protected */
  measure = new TextMeasure();
  /**
   * The page's table and link, kept filled with the chart's data.
   *
   * @protected
   */
  data = new DataTable(this, {
    head: () => this.tableHead(),
    records: (from) => this.tableRecords(from),
    csv: () => this.csv,
    csvRecords: (from) => this.csvRecords(from),
  });
  /**
   * The crosshair's position, or null where it is put away.
   *
   * @protected
   * @type {number | null}
   */
  cursor = null;
  /** @type {((position: Position) => string) | null} */
  #announce = null;
  /** @type {ResizeObserver | null} */
  #observer = null;
  /** @type {AbortController | null} */
  #controller = null;
  #width = 0;
  #height = 0;

  /**
   * Makes the picture's parts inside the element.
   *
   * @protected
   * @returns {P}
   */
  build() {
    throw new TypeError('A chart makes its own picture.');
  }

  /**
   * Draws the picture in its frame.
   *
   * @protected
   * @param {P} parts
   * @param {Frame} frame
   */
  render(parts, frame) {}

  /**
   * Draws the crosshair where it is, or puts it away.
   *
   * @protected
   */
  drawCrosshair() {}

  /**
   * The crosshair's position at an index, or null where there is none.
   *
   * @protected
   * @param {number} index
   * @returns {Position | null}
   */
  position(index) {
    return null;
  }

  /**
   * How many positions the crosshair moves between.
   *
   * @protected
   * @returns {number}
   */
  positionCount() {
    return 0;
  }

  /**
   * What the status element says of a position where the page gives no
   * `announce`.
   *
   * @protected
   * @param {Position} position
   * @returns {string}
   */
  reading(position) {
    return '';
  }

  /**
   * Moves the crosshair to where the pointer is.
   *
   * @protected
   * @param {PointerEvent} event
   */
  point(event) {}

  /**
   * The pointer left the picture: the crosshair is put away, unless the
   * picture has the focus and the keyboard may be moving it.
   *
   * @protected
   * @param {PointerEvent} event
   */
  left(event) {
    if (!this.parts?.svg.matches(':focus')) {
      this.move(null);
    }
  }

  /**
   * The position a crosshair that is away first goes to; undefined for the
   * last.
   *
   * @protected
   * @returns {number | undefined}
   */
  entry() {
    return undefined;
  }

  /**
   * A key moved the crosshair to a position, or put it away: a chart whose
   * view moves brings the position into view.
   *
   * @protected
   * @param {number | null} index
   */
  keyed(index) {}

  /**
   * The table's column headings.
   *
   * @protected
   * @returns {ReadonlyArray<string>}
   */
  tableHead() {
    return [];
  }

  /**
   * The table's rows from the `from`th on, the first cell of each its
   * heading. A chart that tells its table of nothing but the whole of its
   * data is asked for them all.
   *
   * @protected
   * @param {number} [from]
   * @returns {ReadonlyArray<ReadonlyArray<string>>}
   */
  tableRecords(from) {
    return [];
  }

  /**
   * The data as CSV.
   *
   * @returns {string}
   */
  get csv() {
    return '';
  }

  /**
   * The CSV's records from the `from`th on, each ended, the header the first
   * of them and the table's row `n` the record `n + 1`: what a chart whose
   * data grows gives, so that its CSV grows by what was added. Null for a CSV
   * that is made whole.
   *
   * @protected
   * @param {number} from
   * @returns {ReadonlyArray<string> | null}
   */
  csvRecords(from) {
    return null;
  }

  /**
   * What the status element says of a crosshair position; null for the
   * default reading.
   */
  get announce() {
    return this.#announce;
  }

  set announce(value) {
    this.#announce = value;
  }

  /**
   * Where the crosshair is, or null.
   *
   * @returns {Position | null}
   */
  get crosshair() {
    return this.cursor === null ? null : this.position(this.cursor);
  }

  connectedCallback() {
    const parts = (this.parts ??= this.build());
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    parts.svg.addEventListener('keydown', (event) => this.#key(event), { signal });
    parts.svg.addEventListener('blur', () => this.move(null), { signal });
    parts.svg.addEventListener('pointermove', (event) => this.point(event), { signal });
    parts.svg.addEventListener('pointerleave', (event) => this.left(event), { signal });
    this.data.listen(signal);
    this.#observer = new ResizeObserver(() => this.#resize());
    this.#observer.observe(parts.svg);
    this.#name();
    this.#resize();
  }

  disconnectedCallback() {
    this.#controller?.abort();
    this.#controller = null;
    this.#observer?.disconnect();
    this.#observer = null;
    this.frames.cancel();
    this.data.release();
  }

  /**
   * An attribute was written. One written as it was changes nothing; the
   * name and the description are given to the picture, and are no part of the
   * data or of how it reads, so the table and the CSV stay as they are.
   *
   * @param {string} name
   * @param {string | null} before
   * @param {string | null} value
   */
  attributeChangedCallback(name, before, value) {
    if (value === before) {
      return;
    }
    if (name === 'label' || name === 'description') {
      this.#name();
      return;
    }
    this.changed();
  }

  #name() {
    if (!this.parts) {
      return;
    }
    text(this.parts.title, this.getAttribute('label') ?? '');
    text(this.parts.description, this.getAttribute('description') ?? '');
  }

  /**
   * The data or how it reads changed: the table and the CSV are out of date,
   * and the picture.
   *
   * @protected
   */
  changed() {
    this.data.stale();
    this.frames.request();
  }

  #resize() {
    if (!this.parts) {
      return;
    }
    const box = this.parts.svg.getBoundingClientRect();
    this.measure.read(this.parts.svg);
    this.#width = Math.round(box.width);
    this.#height = Math.round(box.height);
    this.frames.request();
  }

  /**
   * Draws the picture at its size, the plot's top three quarters of the font's
   * size below the picture's and its bottom twice the font's size above the
   * picture's, and tells the page it is drawn.
   */
  #draw() {
    const parts = this.parts;
    if (!parts?.svg.isConnected) {
      return;
    }
    const width = this.#width;
    const height = this.#height;
    if (width <= 0 || height <= 0) {
      return;
    }
    set(parts.svg, 'viewBox', `0 0 ${width} ${height}`);
    const font = this.measure.fontSize;
    const top = Math.ceil(font * 0.75);
    const bottom = height - Math.ceil(font * 2);
    this.render(parts, { width, height, font, top, bottom });
    // The picture and what the chart fills beside it are as this frame leaves
    // them: a page that draws over the chart, or reads where its parts are,
    // does so now.
    this.dispatchEvent(new CustomEvent('draw', { bubbles: true }));
  }

  /**
   * Moves the crosshair to a position, or puts it away, and says so.
   *
   * @protected
   * @param {number | null} index
   */
  move(index) {
    if (index === this.cursor) {
      return;
    }
    this.cursor = index;
    this.drawCrosshair();
    const position = index === null ? null : this.position(index);
    if (this.parts) {
      text(this.parts.status, position ? this.#read(position) : '');
    }
    this.dispatchEvent(new CustomEvent('crosshair', { bubbles: true, detail: position }));
  }

  /** @param {Position} position */
  #read(position) {
    if (this.#announce) {
      return this.#announce(position);
    }
    return this.reading(position);
  }

  /** @param {KeyboardEvent} event */
  #key(event) {
    const next = moveCursor(event.key, this.cursor, this.positionCount(), this.entry());
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    this.move(next);
    this.keyed(next);
  }
}
