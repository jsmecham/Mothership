// `<category-chart>`: one or more series over a horizontal axis of categories,
// each category a band of the plot, drawn as an SVG in the light DOM and styled
// by `styles/charts.css`. With `shape="point"` a value is a marker, and
// otherwise a bar from zero; a value with a low or a high has a whisker over
// that interval. Zero is always on the vertical axis, with a line of its own,
// and horizontal reference lines and bands are marked with their labels.
// Series side by side in a band are told apart by color and by the bar's
// hatching or the marker's shape, and the page's `<ul class="chart-legend">`
// inside the element is filled with an entry for each.
//
// Like `<line-chart>` it has a name and a description, a crosshair moved by
// the pointer or the keyboard from category to category and read into a status
// element, a `draw` event after each drawing, and the same data in the page's
// `<table>` and `<a download>` inside the element; it holds no words of its own, but for the CSV's `low` and `high`
// column names, which `low-label` and `high-label` replace. Nothing moves
// because data arrived: the picture's box is the stylesheet's and the gutter of
// the vertical axis' labels is as wide as the text of `reserve-y`. A value
// outside a vertical domain that was given is cut off at the plot's edge.
import { clipPlot, drawAxisX, drawAxisY, gutter, tickCountY } from './axis.js';
import { bandScale, slots } from './band.js';
import { ChartElement } from './chart-element.js';
import { extent } from './extent.js';
import { fillLegend } from './legend.js';
import { markerPath, markerShape } from './marker.js';
import { coordinate } from './path.js';
import { picture } from './picture.js';
import { drawReferences, referenceValues } from './references.js';
import { linearScale } from './scale.js';
import { keyed, set, show, svg } from './svg.js';
import { csv } from './table.js';
import { niceDomain } from './ticks.js';

/** @import { BandScale } from './band.js' */
/** @import { Frame } from './chart-element.js' */
/** @import { Box } from './labels.js' */
/** @import { Picture } from './picture.js' */
/** @import { Scale } from './scale.js' */
/** @import { CategorySeries, Domain, Format, Interval, Reference } from './series.js' */

/**
 * A series' value of the category under the crosshair.
 *
 * @typedef {object} CategoryEntry
 * @property {CategorySeries} series
 * @property {Interval} value
 */

/**
 * Where the crosshair is: one of the categories.
 *
 * @typedef {object} CategoryPosition
 * @property {string} category
 * @property {number} index
 * @property {number} count
 * @property {ReadonlyArray<CategoryEntry>} entries The series that have a
 *   value here, in the chart's order.
 */

/**
 * @typedef {Picture & {
 *   clip: SVGRectElement,
 *   clipId: string,
 *   measureY: SVGTextElement,
 *   patterns: SVGDefsElement,
 *   references: SVGGElement,
 *   grid: SVGGElement,
 *   zero: SVGLineElement,
 *   axisX: SVGGElement,
 *   axisY: SVGGElement,
 *   series: SVGGElement,
 *   crosshair: SVGRectElement,
 * }} Parts
 */

/** The side of a marker, half a whisker's cap, the widest bar and the gap by a label, in CSS pixels. */
const MARKER = 10;
const CAP = 4;
const WIDEST = 48;
const GAP = 8;
const RESERVE_Y = '000000';

/**
 * The hatching of the bars of the second series and those after it: lines
 * across a 6-pixel tile.
 *
 * @type {ReadonlyArray<string>}
 */
const HATCHES = [
  'M-1,1L1,-1M0,6L6,0M5,7L7,5',
  'M-1,5L1,7M0,0L6,6M5,-1L7,1',
  'M0,3H6',
  'M3,0V6',
  'M0,3H6M3,0V6',
];

/**
 * The fill of the bars of the series at `index`, from zero: the first series'
 * bars are solid, and those after it wear the hatching of their place, as far
 * as there are hatchings.
 *
 * @param {string} id
 * @param {number} index
 */
function hatch(id, index) {
  return index >= 1 && index <= HATCHES.length ? `url("#${id}-hatch-${index + 1}")` : null;
}

/** @extends {ChartElement<Parts, CategoryPosition>} */
export class CategoryChart extends ChartElement {
  static observedAttributes = [
    'label',
    'description',
    'shape',
    'reserve-y',
    'x-label',
    'low-label',
    'high-label',
  ];

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'category-chart') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  /** @type {ReadonlyArray<string>} */
  #categories = [];
  /** @type {ReadonlyArray<CategorySeries>} */
  #series = [];
  /** @type {ReadonlyArray<Reference>} */
  #references = [];
  /** @type {Domain | null} */
  #domainY = null;
  /** @type {Format} */
  #formatY = String;
  /** @type {BandScale | null} */
  #bands = null;
  /** @type {Scale | null} */
  #y = null;

  /** The categories' names, in their order along the axis. */
  get categories() {
    return this.#categories;
  }

  set categories(value) {
    this.#categories = value;
    this.cursor = null;
    this.changed();
  }

  /** The series, in the order they are drawn in a band and named. */
  get series() {
    return this.#series;
  }

  set series(value) {
    this.#series = value;
    this.changed();
  }

  /** Horizontal lines and bands; the vertical axis always has room for them. */
  get references() {
    return this.#references;
  }

  set references(value) {
    this.#references = value;
    this.frames.request();
  }

  /** The vertical axis' ends; null for nice ends around zero, the values and the references. */
  get domainY() {
    return this.#domainY;
  }

  set domainY(value) {
    this.#domainY = value;
    this.frames.request();
  }

  /** How a value reads, on the axis, in the table and at the crosshair. */
  get formatY() {
    return this.#formatY;
  }

  set formatY(value) {
    this.#formatY = value;
    this.changed();
  }

  /**
   * @protected
   * @returns {Parts}
   */
  build() {
    const made = picture(this, 'category-chart');
    const clipPath = svg('clipPath');
    clipPath.id = `${made.id}-clip`;
    const clip = svg('rect');
    clipPath.append(clip);
    const patterns = svg('defs');
    HATCHES.forEach((lines, index) => {
      // The series' color reaches the tile through its ordinal, as it reaches the series.
      const pattern = svg('pattern');
      pattern.id = `${made.id}-hatch-${index + 2}`;
      set(pattern, 'data-ordinal', index + 2);
      set(pattern, 'patternUnits', 'userSpaceOnUse');
      set(pattern, 'width', 6);
      set(pattern, 'height', 6);
      const ground = svg('rect', 'chart-hatch-ground');
      set(ground, 'width', 6);
      set(ground, 'height', 6);
      const path = svg('path', 'chart-hatch-lines');
      set(path, 'd', lines);
      pattern.append(ground, path);
      patterns.append(pattern);
    });
    const measureY = svg('text', 'chart-measure');
    set(measureY, 'aria-hidden', 'true');
    const parts = {
      ...made,
      clip,
      clipId: clipPath.id,
      measureY,
      patterns,
      references: svg('g', 'chart-references'),
      grid: svg('g', 'chart-grid'),
      zero: svg('line', 'chart-zero'),
      axisX: svg('g', 'chart-axis chart-axis-x'),
      axisY: svg('g', 'chart-axis chart-axis-y'),
      series: svg('g', 'chart-series'),
      crosshair: svg('rect', 'chart-crosshair-band'),
    };
    for (const group of [parts.grid, parts.axisX, parts.axisY, parts.zero]) {
      set(group, 'aria-hidden', 'true');
    }
    show(parts.crosshair, false);
    made.svg.append(
      patterns,
      clipPath,
      measureY,
      parts.crosshair,
      parts.grid,
      parts.references,
      parts.axisX,
      parts.axisY,
      parts.series,
      parts.zero,
    );
    return parts;
  }

  /**
   * @protected
   * @param {Parts} parts
   * @param {Frame} frame
   */
  render(parts, { width, font, top, bottom }) {
    // The vertical axis: zero, the values with their intervals, and the references.
    const values = this.#series.flatMap((series) =>
      series.values.flatMap((one) => (one ? [one.value, one.low, one.high] : [])),
    );
    const found = extent([
      ...values.filter((value) => value !== undefined),
      ...referenceValues(this.#references),
    ]);
    const span = extent([0, ...(found ?? [1])]) ?? [0, 1];
    const countY = tickCountY(top, bottom, font);
    const domainY = this.#domainY ?? niceDomain(span[0], span[1], countY);
    const y = linearScale(domainY, [bottom, top]);
    this.#y = y;
    const lowY = Math.min(domainY[0], domainY[1]);
    const highY = Math.max(domainY[0], domainY[1]);
    // With no value and no domain given there is no axis to name.
    const ticksY = found || this.#domainY ? y.ticks(countY) : [];
    const left = gutter(parts.measureY, this.getAttribute('reserve-y') ?? RESERVE_Y, this.measure);
    const right = Math.max(left + 1, width - GAP);
    /** @type {Box} */
    const plot = { x: left, y: top, width: right - left, height: bottom - top };

    drawAxisY(parts, ticksY, y, this.#formatY, left, right, font);
    const zeroInside = ticksY.length > 0 && lowY <= 0 && highY >= 0;
    show(parts.zero, zeroInside);
    set(parts.zero, 'x1', left);
    set(parts.zero, 'x2', right);
    set(parts.zero, 'y1', y.position(0).toFixed(1));
    set(parts.zero, 'y2', y.position(0).toFixed(1));

    clipPlot(parts.clip, plot);

    // The categories' bands and their names, each under its band; one that
    // would meet the name before it gives way.
    const bands = bandScale(this.#categories.length, left, right);
    this.#bands = bands;
    drawAxisX(
      parts.axisX,
      this.#categories.map((category, index) => ({ value: category, at: bands.centre(index) })),
      width,
      bottom,
      font,
      this.measure,
    );

    // The series, side by side in each band: a bar from zero or a marker, and its whisker.
    const points = this.getAttribute('shape') === 'point';
    const { width: wide, offsets } = slots(this.#series.length, bands.width, WIDEST);
    const base = y.position(Math.min(highY, Math.max(lowY, 0)));
    const groups = keyed(
      parts.series,
      this.#series.map((series) => series.id),
      () => svg('g'),
    );
    this.#series.forEach((series, ordinal) => {
      const group = groups[ordinal];
      if (!group) {
        return;
      }
      set(group, 'data-series', series.id);
      set(group, 'data-ordinal', ordinal + 1);
      set(group, 'clip-path', `url(#${parts.clipId})`);
      const marks = keyed(
        group,
        this.#categories.map((_, index) => String(index)),
        () => {
          const mark = svg('g', 'chart-value');
          // The whisker over the bar, and the marker over the whisker.
          mark.append(
            svg('rect', 'chart-bar'),
            svg('path', 'chart-whisker'),
            svg('path', 'chart-marker'),
          );
          return mark;
        },
      );
      this.#categories.forEach((_, index) => {
        const mark = marks[index];
        const bar = mark?.querySelector('rect');
        const [whisker, marker] = mark?.querySelectorAll('path') ?? [];
        if (!mark || !bar || !marker || !whisker) {
          return;
        }
        const one = series.values[index] ?? null;
        show(mark, one !== null && Number.isFinite(one.value));
        if (!one || !Number.isFinite(one.value)) {
          return;
        }
        const centre = bands.centre(index) + (offsets[ordinal] ?? 0);
        const at = y.position(one.value);
        show(bar, !points);
        show(marker, points);
        if (points) {
          const side = Math.min(MARKER, Math.max(4, wide));
          set(marker, 'd', markerPath(markerShape(ordinal + 1), centre, at, side));
        } else {
          set(bar, 'x', (centre - wide / 2).toFixed(1));
          set(bar, 'width', wide.toFixed(1));
          set(bar, 'y', Math.min(at, base).toFixed(1));
          set(bar, 'height', Math.abs(at - base).toFixed(1));
          // Through the style, which stands over the stylesheet's fill as an attribute would not.
          bar.style.fill = hatch(parts.id, ordinal) ?? '';
        }
        const interval = one.low !== undefined || one.high !== undefined;
        show(whisker, interval);
        if (!interval) {
          return;
        }
        // The interval, with a cap at either end that is given.
        const c = coordinate;
        const low = y.position(one.low ?? one.value);
        const high = y.position(one.high ?? one.value);
        /** @param {number} end */
        const cap = (end) => `M${c(centre - CAP)},${c(end)}H${c(centre + CAP)}`;
        set(
          whisker,
          'd',
          `M${c(centre)},${c(low)}V${c(high)}${one.low === undefined ? '' : cap(low)}${one.high === undefined ? '' : cap(high)}`,
        );
      });
    });

    // The references' labels take the first of their places that is free.
    this.measure.placeLabels(
      drawReferences(parts.references, this.#references, y, plot, this.measure),
      [],
    );

    this.drawCrosshair();
    this.data.fill();
    fillLegend(
      this,
      this.#series.map((series, index) => ({
        id: series.id,
        label: series.label,
        ordinal: index + 1,
        kind: points ? /** @type {const} */ ('marker') : /** @type {const} */ ('bar'),
        fill: hatch(parts.id, index),
      })),
    );
  }

  /**
   * @protected
   * @param {number} index
   * @returns {CategoryPosition | null}
   */
  position(index) {
    const category = this.#categories[index];
    if (category === undefined) {
      return null;
    }
    /** @type {Array<CategoryEntry>} */
    const entries = [];
    for (const series of this.#series) {
      const value = series.values[index];
      if (value && Number.isFinite(value.value)) {
        entries.push({ series, value });
      }
    }
    return { category, index, count: this.#categories.length, entries };
  }

  /** @protected */
  positionCount() {
    return this.#categories.length;
  }

  /** @protected */
  drawCrosshair() {
    const parts = this.parts;
    const bands = this.#bands;
    const y = this.#y;
    if (!parts || !bands || !y) {
      return;
    }
    const inside = this.cursor !== null && this.cursor < bands.count;
    show(parts.crosshair, inside);
    if (this.cursor === null || !inside) {
      return;
    }
    const top = Math.min(y.range[0], y.range[1]);
    set(parts.crosshair, 'x', (bands.centre(this.cursor) - bands.step / 2).toFixed(1));
    set(parts.crosshair, 'width', bands.step.toFixed(1));
    set(parts.crosshair, 'y', top);
    set(parts.crosshair, 'height', Math.abs(y.range[0] - y.range[1]));
  }

  /**
   * A value as it reads: the value, and its interval in brackets where it has
   * one.
   *
   * @param {Interval} one
   */
  #readValue(one) {
    const value = this.#formatY(one.value);
    if (one.low === undefined && one.high === undefined) {
      return value;
    }
    const low = one.low === undefined ? '' : this.#formatY(one.low);
    const high = one.high === undefined ? '' : this.#formatY(one.high);
    return `${value} [${low}, ${high}]`;
  }

  /**
   * @protected
   * @param {CategoryPosition} position
   */
  reading(position) {
    return [
      position.category,
      ...position.entries.map((entry) => `${entry.series.label} ${this.#readValue(entry.value)}`),
    ].join(', ');
  }

  /**
   * @protected
   * @param {PointerEvent} event
   */
  point(event) {
    const parts = this.parts;
    const bands = this.#bands;
    if (!parts || !bands) {
      return;
    }
    const index = bands.index(event.clientX - parts.svg.getBoundingClientRect().left);
    this.move(index < 0 ? null : index);
  }

  /**
   * The table: a head of the series' labels and a row per category.
   *
   * @protected
   */
  tableHead() {
    return [this.getAttribute('x-label') ?? '', ...this.#series.map((series) => series.label)];
  }

  /** @protected */
  tableRecords() {
    return this.#categories.map((category, index) => [
      category,
      ...this.#series.map((series) => {
        const one = series.values[index];
        return one && Number.isFinite(one.value) ? this.#readValue(one) : '';
      }),
    ]);
  }

  /**
   * The data as CSV: a category per record, and for each series its value
   * and, where any of its values has an interval, the interval's low and high.
   */
  get csv() {
    const low = this.getAttribute('low-label') ?? 'low';
    const high = this.getAttribute('high-label') ?? 'high';
    const columns = this.#series.map((series) => ({
      series,
      interval: series.values.some((one) => one?.low !== undefined || one?.high !== undefined),
    }));
    return csv(
      [
        this.getAttribute('x-label') ?? 'x',
        ...columns.flatMap(({ series, interval }) =>
          interval
            ? [series.label, `${series.label} ${low}`, `${series.label} ${high}`]
            : [series.label],
        ),
      ],
      this.#categories.map((category, index) => [
        category,
        ...columns.flatMap(({ series, interval }) => {
          const one = series.values[index];
          const value = one && Number.isFinite(one.value) ? one : null;
          return interval
            ? [value?.value ?? null, value?.low ?? null, value?.high ?? null]
            : [value?.value ?? null];
        }),
      ]),
    );
  }
}
