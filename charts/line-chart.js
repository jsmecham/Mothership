// `<line-chart>`: one or more series over a horizontal axis of numbers or of
// time, drawn as an SVG in the light DOM and styled by `styles/charts.css`.
// Each series is a line, steps, a smooth curve or an area, told from the others
// by its dash and its marker's shape as well as its color. Beside the series it
// marks horizontal reference lines and bands, shaded ranges of the horizontal
// axis (or rectangles of both axes), points with a shape and a label, and the
// present moment: a line across the plot at it, which `now-label` names, or
// with `now-shape="tint"` a tint over the part of the plot still to come, under
// the series, with a hairline at its edge and no label. The labels on the plot
// (at the lines' ends, of the references, the ranges, the marks and the present
// moment) keep clear of one another and inside the plot (a range's label that
// its rectangle cannot hold adjoins it on the outside, along its top edge), and
// the horizontal axis' labels inside the picture. An axis runs backwards where
// its domain is given highest first. A value outside a vertical domain that was
// given is cut off at the plot's edge, or with `clamp` drawn on the edge; the
// table, the CSV, the end label and the crosshair read the value itself either
// way. `limitY` keeps a vertical axis left to the data inside two values, so
// one far value does not flatten the rest. `axisMarks` marks positions on the
// horizontal axis itself, each with its label. The page's
// `<ul class="chart-legend">` inside the element is filled with an entry for
// each series, drawn as its line is. The picture has a name and a description,
// a crosshair moved by the pointer or the keyboard (the arrow keys by one
// position, Page Up and Page Down by a tenth, Home and End; Escape puts it
// away) whose reading is written to a status element, and, where the page puts
// a `<table>` and an `<a download>` inside the element, the same data as a
// table and as CSV, each kept up to date, or filled as the disclosure inside
// the element that holds it opens; with `marks-label` they have a column of
// that name, which names the marks at each position. A mark whose `drawLabel`
// is false is drawn without its label, which the table alone gives. A series
// whose `listed` is false is drawn and named nowhere else: not in the table,
// the CSV, the legend or at the crosshair.
//
// The element holds no words of its own: the page gives the name, the
// description, the series' labels and the formats. Data is set through
// properties; `appendPoints` adds points to a series already drawn, and every
// change is drawn once, in the next animation frame.
//
// Nothing moves because data arrived. The picture's box is the stylesheet's,
// whatever is in it, and the plot's edges inside it do not depend on the data:
// the gutter of the vertical axis' labels is as wide as the text of
// `reserve-y`, and the gutter of the end labels as wide as the text of
// `reserve-end`, each a sample of the longest label the page expects (a default
// of a few figures stands in for either). A label longer than its gutter
// overflows it and moves nothing. With `domainX` and `domainY` given the axes
// stand still as points are appended; left to the data they change inside the
// same plot. Before any data the picture is the same box, with no axis of a
// domain it was not given, and `aria-busy="true"` on the element marks it as
// loading.
import { clipPlot, drawAxisX, drawAxisY, gutter, tickCountX, tickCountY } from './axis.js';
import { ChartElement } from './chart-element.js';
import { downsample } from './downsample.js';
import { extent } from './extent.js';
import { fillLegend } from './legend.js';
import { clampToDomain, limitedDomain } from './limit.js';
import { markerPath, markerShape } from './marker.js';
import { drawMarks, square } from './marks.js';
import { nearestIndex } from './nearest.js';
import { areaPath, shapePath } from './path.js';
import { picture } from './picture.js';
import { nowShape, stillToCome } from './present.js';
import { drawRanges } from './ranges.js';
import { drawReferences, referenceValues } from './references.js';
import { linearScale, timeScale } from './scale.js';
import { keyed, pool, set, show, svg, text } from './svg.js';
import { csv, rowsOf, withMarks } from './table.js';
import { niceDomain } from './ticks.js';
import { timeInterval, timeTickFormat } from './time-ticks.js';

/** @import { Frame } from './chart-element.js' */
/** @import { Box } from './labels.js' */
/** @import { MarkKind } from './marks.js' */
/** @import { Picture } from './picture.js' */
/** @import { Scale } from './scale.js' */
/** @import { AxisMark, Domain, Format, Mark, Point, Range, Reference, Series } from './series.js' */
/** @import { MarkedRow, Row } from './table.js' */
/** @import { LabelRequest } from './text-measure.js' */

/**
 * A series' point under the crosshair.
 *
 * @typedef {object} CrosshairEntry
 * @property {Series} series
 * @property {Point} point
 */

/**
 * Where the crosshair is: one of the positions the series have values at.
 *
 * @typedef {object} CrosshairPosition
 * @property {number} x
 * @property {number} index The position's place among all of them, from zero.
 * @property {number} count How many positions there are.
 * @property {ReadonlyArray<CrosshairEntry>} entries The series that have a
 *   point here, in the chart's order.
 */

/**
 * @typedef {object} Held
 * @property {Series} series
 * @property {ReadonlyArray<Point>} points The series' points; a copy of the
 *   chart's own once a point was appended.
 * @property {Array<Point> | null} appended
 */

/**
 * What was last drawn of a series, so that points appended since are all
 * that is added.
 *
 * @typedef {object} Drawn
 * @property {string} key
 * @property {ReadonlyArray<Point>} points
 * @property {number} count
 * @property {string} d
 */

/**
 * @typedef {Picture & {
 *   clip: SVGRectElement,
 *   clipId: string,
 *   measureY: SVGTextElement,
 *   measureEnd: SVGTextElement,
 *   ranges: SVGGElement,
 *   references: SVGGElement,
 *   grid: SVGGElement,
 *   axisX: SVGGElement,
 *   axisY: SVGGElement,
 *   series: SVGGElement,
 *   marks: SVGGElement,
 *   axisMarks: SVGGElement,
 *   now: SVGGElement,
 *   ahead: SVGGElement,
 *   crosshair: SVGGElement,
 *   crosshairLine: SVGLineElement,
 *   crosshairMarkers: SVGGElement,
 * }} Parts
 */

/** The side of a marker, and the gap between an end marker and its label, in CSS pixels. */
const MARKER = 8;
const GAP = 8;
/** The gutters' widths where the page reserves none: these many figures. */
const RESERVE_Y = '000000';
const RESERVE_END = '000000000000';
/** @type {MarkKind} */
const MARK = { className: 'chart-mark', attribute: 'data-mark', label: 'mark' };
/** @type {MarkKind} */
const AXIS_MARK = { className: 'chart-axis-mark', attribute: 'data-axis-mark', label: 'axis' };

/** @extends {ChartElement<Parts, CrosshairPosition>} */
export class LineChart extends ChartElement {
  static observedAttributes = [
    'label',
    'description',
    'scale',
    'time-zone',
    'end-labels',
    'reserve-y',
    'reserve-end',
    'clamp',
    'now-label',
    'now-shape',
    'marks-label',
    'x-label',
  ];

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'line-chart') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  /** @type {Array<Held>} */
  #held = [];
  /** @type {ReadonlyArray<Reference>} */
  #references = [];
  /** @type {ReadonlyArray<Range>} */
  #ranges = [];
  /** @type {ReadonlyArray<Mark>} */
  #marks = [];
  /** @type {ReadonlyArray<AxisMark>} */
  #axisMarks = [];
  /** @type {Domain | null} */
  #limitY = null;
  /** @type {number | null} */
  #now = null;
  /** @type {Domain | null} */
  #domainX = null;
  /** @type {Domain | null} */
  #domainY = null;
  /** @type {Format | null} */
  #formatX = null;
  /** @type {Format} */
  #formatY = String;
  /** @type {Format | null} */
  #formatTickX = null;
  /** @type {Map<string, Drawn>} */
  #drawn = new Map();
  /** @type {{ zone: string | undefined, format: Intl.DateTimeFormat } | null} */
  #readsX = null;
  /** @type {Array<Row> | null} */
  #rows = null;
  /** @type {Scale | null} */
  #x = null;
  /** @type {Scale | null} */
  #y = null;
  /**
   * The position a value is drawn at: the scale's, or the plot's edge for a
   * value clamped.
   *
   * @type {((value: number) => number) | null}
   */
  #yAt = null;

  /**
   * The series, in the order they are drawn and named.
   *
   * @returns {ReadonlyArray<Series>}
   */
  get series() {
    return this.#held.map((held) => ({ ...held.series, points: held.points }));
  }

  set series(value) {
    this.#held = value.map((series) => ({ series, points: series.points, appended: null }));
    this.#drawn.clear();
    this.#rows = null;
    this.move(null);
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

  /** Shaded ranges of the horizontal axis. */
  get ranges() {
    return this.#ranges;
  }

  set ranges(value) {
    this.#ranges = value;
    this.frames.request();
  }

  /** Points marked with a shape and a label, where they are inside the plot. */
  get marks() {
    return this.#marks;
  }

  set marks(value) {
    this.#marks = value;
    this.changed();
  }

  /** Positions marked on the horizontal axis itself, each with its label. */
  get axisMarks() {
    return this.#axisMarks;
  }

  set axisMarks(value) {
    this.#axisMarks = value;
    this.frames.request();
  }

  /**
   * The values a vertical axis left to the data stays inside, lowest first;
   * null for none. With `clamp`, a value beyond them is drawn on the plot's
   * edge.
   */
  get limitY() {
    return this.#limitY;
  }

  set limitY(value) {
    this.#limitY = value;
    this.frames.request();
  }

  /** The present moment on the horizontal axis, marked where it is inside the domain. */
  get now() {
    return this.#now;
  }

  set now(value) {
    this.#now = value;
    this.frames.request();
  }

  /**
   * The horizontal axis' ends, the highest first for an axis that runs
   * backwards; null for what the series span.
   */
  get domainX() {
    return this.#domainX;
  }

  set domainX(value) {
    this.#domainX = value;
    this.#rows = null;
    this.move(null);
    this.changed();
  }

  /** The vertical axis' ends; null for nice ends around the series and the references. */
  get domainY() {
    return this.#domainY;
  }

  set domainY(value) {
    this.#domainY = value;
    this.frames.request();
  }

  /** How a position reads in the table and at the crosshair; null for the default. */
  get formatX() {
    return this.#formatX;
  }

  set formatX(value) {
    this.#formatX = value;
    this.changed();
  }

  /** How a value reads, on the axis, in the table, at a line's end and at the crosshair. */
  get formatY() {
    return this.#formatY;
  }

  set formatY(value) {
    this.#formatY = value;
    this.changed();
  }

  /**
   * How a position reads on the axis; null for `formatX` or, on a time axis,
   * the tick's own fields.
   */
  get formatTickX() {
    return this.#formatTickX;
  }

  set formatTickX(value) {
    this.#formatTickX = value;
    this.changed();
  }

  /**
   * Adds points to the end of the series `id`. Where the axes do not move for
   * them, only their segments are added to the line already drawn.
   *
   * @param {string} id
   * @param {...Point} points
   */
  appendPoints(id, ...points) {
    const held = this.#held.find((one) => one.series.id === id);
    if (!held || points.length === 0) {
      return;
    }
    const listed = this.#listed;
    const index = listed.indexOf(held);
    if (!held.appended) {
      held.appended = [...held.points];
      held.points = held.appended;
      // The line drawn is of the same points, in the array they came in.
      const drawn = this.#drawn.get(id);
      if (drawn) {
        drawn.points = held.appended;
      }
    }
    for (const point of points) {
      held.appended.push(point);
      const last = this.#rows?.at(-1);
      const beyond = !last || (this.#reversed ? point.x < last.x : point.x > last.x);
      // A series the table does not name adds no row.
      if (index < 0) {
        continue;
      }
      if (this.#rows && Number.isFinite(point.y) && beyond) {
        this.#rows.push({
          x: point.x,
          points: listed.map((_, column) => (column === index ? point : null)),
        });
      } else if (Number.isFinite(point.y)) {
        this.#rows = null;
      }
    }
    this.changed();
  }

  /**
   * The picture and the status element, made once; the page's own status
   * element is used.
   *
   * @protected
   * @returns {Parts}
   */
  build() {
    const made = picture(this, 'line-chart');
    const clipPath = svg('clipPath');
    clipPath.id = `${made.id}-clip`;
    const clip = svg('rect');
    clipPath.append(clip);
    const crosshair = svg('g', 'chart-crosshair');
    const crosshairLine = svg('line', 'chart-crosshair-line');
    const crosshairMarkers = svg('g');
    crosshair.append(crosshairLine, crosshairMarkers);
    show(crosshair, false);
    const measureY = svg('text', 'chart-measure');
    const measureEnd = svg('text', 'chart-measure chart-end-label');
    set(measureY, 'aria-hidden', 'true');
    set(measureEnd, 'aria-hidden', 'true');
    const parts = {
      ...made,
      clip,
      clipId: clipPath.id,
      measureY,
      measureEnd,
      ranges: svg('g', 'chart-ranges'),
      references: svg('g', 'chart-references'),
      grid: svg('g', 'chart-grid'),
      axisX: svg('g', 'chart-axis chart-axis-x'),
      axisY: svg('g', 'chart-axis chart-axis-y'),
      series: svg('g', 'chart-series'),
      marks: svg('g', 'chart-marks'),
      axisMarks: svg('g', 'chart-axis-marks'),
      now: svg('g', 'chart-now'),
      ahead: svg('g', 'chart-ahead'),
      crosshair,
      crosshairLine,
      crosshairMarkers,
    };
    for (const group of [
      parts.grid,
      parts.axisX,
      parts.axisY,
      parts.ranges,
      parts.now,
      parts.ahead,
    ]) {
      set(group, 'aria-hidden', 'true');
    }
    parts.now.append(
      svg('line', 'chart-now-line'),
      svg('circle', 'chart-now-pulse'),
      svg('circle', 'chart-now-dot'),
      svg('text', 'chart-now-label'),
    );
    show(parts.now, false);
    parts.ahead.append(svg('rect', 'chart-ahead-tint'), svg('line', 'chart-ahead-edge'));
    show(parts.ahead, false);
    made.svg.append(
      clipPath,
      measureY,
      measureEnd,
      parts.ranges,
      parts.grid,
      parts.ahead,
      parts.references,
      parts.axisX,
      parts.axisY,
      parts.series,
      parts.marks,
      parts.axisMarks,
      parts.now,
      crosshair,
    );
    return parts;
  }

  get #time() {
    return this.getAttribute('scale') === 'time';
  }

  get #timeZone() {
    return this.getAttribute('time-zone') ?? undefined;
  }

  /** Whether the horizontal axis runs backwards: its domain was given highest first. */
  get #reversed() {
    return this.#domainX !== null && this.#domainX[0] > this.#domainX[1];
  }

  /** The series the table, the CSV, the legend and the crosshair name, in the chart's order. */
  get #listed() {
    return this.#held.filter((held) => held.series.listed !== false);
  }

  /** The positions the listed series have values at, from the picture's left to its right. */
  #rowsNow() {
    if (!this.#rows) {
      const rows = rowsOf(this.#listed);
      this.#rows = this.#reversed ? rows.reverse() : rows;
    }
    return this.#rows;
  }

  /** @param {number} value */
  #readX(value) {
    if (this.#formatX) {
      return this.#formatX(value);
    }
    if (!this.#time) {
      return String(value);
    }
    const timeZone = this.#timeZone;
    // One format for every row and crosshair reading, made again for another time zone.
    if (!this.#readsX || this.#readsX.zone !== timeZone) {
      this.#readsX = {
        zone: timeZone,
        format: new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'medium',
          ...(timeZone === undefined ? {} : { timeZone }),
        }),
      };
    }
    return this.#readsX.format.format(value);
  }

  /**
   * @protected
   * @param {Parts} parts
   * @param {Frame} frame
   */
  render(parts, { width, font, top, bottom }) {
    // The vertical axis first: its labels' width is the plot's left edge.
    const values = [
      ...this.#held.flatMap((held) => held.points.map((point) => point.y)),
      ...referenceValues(this.#references),
    ];
    const found = extent(values);
    const span = found ?? [0, 1];
    const countY = tickCountY(top, bottom, font);
    const nice = niceDomain(span[0], span[1], countY);
    const domainY = this.#domainY ?? limitedDomain(nice, this.#limitY);
    const y = linearScale(domainY, [bottom, top]);
    const lowY = Math.min(domainY[0], domainY[1]);
    const highY = Math.max(domainY[0], domainY[1]);
    // With no value and no domain given there is no axis to name.
    const ticksY = found || this.#domainY ? y.ticks(countY) : [];
    // The gutters are as wide as the text reserved for them, whatever the labels are.
    const left = gutter(parts.measureY, this.getAttribute('reserve-y') ?? RESERVE_Y, this.measure);

    // The series' groups, and their end labels: the labels' width is the plot's right edge.
    const endLabels = this.hasAttribute('end-labels');
    const groups = keyed(
      parts.series,
      this.#held.map((held) => held.series.id),
      () => {
        const group = svg('g');
        group.append(
          svg('path', 'chart-area'),
          svg('path', 'chart-line'),
          svg('path', 'chart-marker'),
          svg('text', 'chart-end-label'),
        );
        return group;
      },
    );
    const reserveEnd = this.getAttribute('reserve-end') ?? RESERVE_END;
    text(parts.measureEnd, endLabels ? reserveEnd : '');
    const right = endLabels
      ? Math.ceil(this.measure.widthOf(parts.measureEnd, `end:${reserveEnd}`)) + MARKER + GAP
      : MARKER;
    const ends = this.#held.map((held, index) => {
      const group = groups[index];
      const label = group?.querySelector('text');
      const last = held.points.findLast((point) => Number.isFinite(point.y));
      if (!group || !label) {
        return null;
      }
      set(group, 'data-series', held.series.id);
      set(group, 'data-ordinal', index + 1);
      const value = endLabels && last ? `${held.series.label} ${this.#formatY(last.y)}` : '';
      text(label, value);
      return { group, label, last, ordinal: index + 1 };
    });
    const plotRight = Math.max(left + 1, width - right);

    // The horizontal axis.
    const spanX = extent(this.#held.flatMap((held) => held.points.map((point) => point.x)));
    const domainX = this.#domainX ?? spanX ?? [0, 1];
    const x = this.#time
      ? timeScale(domainX, [left, plotRight], this.#timeZone)
      : linearScale(domainX, [left, plotRight]);
    this.#x = x;
    this.#y = y;
    const lowX = Math.min(domainX[0], domainX[1]);
    const highX = Math.max(domainX[0], domainX[1]);
    const countX = tickCountX(left, plotRight, font);
    const ticksX = spanX || this.#domainX ? x.ticks(countX) : [];
    const formatTick =
      this.#formatTickX ??
      (this.#time
        ? timeTickFormat(timeInterval(domainX[0], domainX[1], countX).unit, this.#timeZone)
        : (this.#formatX ?? String));
    drawAxisX(
      parts.axisX,
      // From the picture's left to its right, whichever way the axis runs.
      ticksX
        .map((tick) => ({ value: formatTick(tick), at: x.position(tick) }))
        .toSorted((a, b) => a.at - b.at),
      width,
      bottom,
      font,
      this.measure,
    );

    // The grid and the vertical axis' labels.
    drawAxisY(parts, ticksY, y, this.#formatY, left, plotRight, font);

    /** @type {Box} */
    const plot = { x: left, y: top, width: plotRight - left, height: bottom - top };
    clipPlot(parts.clip, plot);

    const tall = this.measure.lineHeight;
    const rangeLabels = drawRanges(parts.ranges, this.#ranges, x, y, plot, this.measure);
    const referenceLabels = drawReferences(
      parts.references,
      this.#references,
      y,
      plot,
      this.measure,
    );

    // The series: the area, the line, and the marker and the label at its end.
    const clamp = this.hasAttribute('clamp');
    const yAt = clamp
      ? (/** @type {number} */ value) => y.position(clampToDomain(value, lowY, highY))
      : y.position;
    this.#yAt = yAt;
    const columns = Math.max(1, Math.round(plotRight - left));
    const baseline = Math.min(Math.max(0, lowY), highY);
    const key = `${clamp}|${domainX.join()}|${domainY.join()}|${left}|${plotRight}|${top}|${bottom}`;
    // What a label keeps clear of: the markers, and the labels placed before it.
    /** @type {Array<Box>} */
    const taken = [];
    /** @type {Array<LabelRequest>} */
    const endLabelled = [];
    this.#held.forEach((held, index) => {
      const end = ends[index];
      if (!end) {
        return;
      }
      const [area, line, marker] = end.group.querySelectorAll('path');
      if (!area || !line || !marker) {
        return;
      }
      const shape = held.series.shape ?? 'line';
      const points = downsample(held.points, columns, domainX[0], domainX[1]);
      const drawn = this.#drawn.get(held.series.id);
      const seriesKey = `${shape}|${key}`;
      let d;
      // A curve's last segment bends to the point appended after it, so a curve is drawn whole.
      if (
        shape !== 'smooth' &&
        points === held.points &&
        drawn?.key === seriesKey &&
        drawn.points === held.points
      ) {
        d = drawn.d + shapePath(shape, points, x.position, yAt, drawn.count);
      } else {
        d = shapePath(shape, points, x.position, yAt);
      }
      set(line, 'd', d);
      // Only a line of every point can be added to; a downsampled one is drawn whole.
      if (points === held.points) {
        this.#drawn.set(held.series.id, { key: seriesKey, points, count: points.length, d });
      } else {
        this.#drawn.delete(held.series.id);
      }
      set(line, 'clip-path', `url(#${parts.clipId})`);
      set(area, 'clip-path', `url(#${parts.clipId})`);
      set(
        area,
        'd',
        held.series.area === true ? areaPath(points, x.position, yAt, baseline, shape) : null,
      );
      const last = end.last;
      const inside = last !== undefined && last.x >= lowX && last.x <= highX;
      show(marker, inside);
      if (!last || !inside) {
        show(end.label, false);
        return;
      }
      const px = x.position(last.x);
      const py = yAt(last.y);
      set(marker, 'd', markerPath(held.series.marker ?? markerShape(end.ordinal), px, py, MARKER));
      taken.push(square(px, py, MARKER));
      // Beside the marker, in the gutter kept for it; else above or below it, or before it.
      const after = px + MARKER / 2 + GAP / 2;
      const request = this.measure.request(
        end.label,
        'end',
        { x: left, y: 0, width: width - left, height: bottom },
        (wide) => [
          { x: after, y: py - tall / 2 },
          { x: after, y: py - tall - 2 },
          { x: after, y: py + 2 },
          { x: px - MARKER / 2 - GAP / 2 - wide, y: py - tall / 2 },
        ],
      );
      if (request) {
        endLabelled.push(request);
      }
    });

    // The marks: a shape at a point of the plot, with its label around it.
    const markLabelled = drawMarks(
      parts.marks,
      MARK,
      this.#marks,
      (mark) => {
        const inside =
          mark.x >= lowX && mark.x <= highX && (clamp || (mark.y >= lowY && mark.y <= highY));
        if (!inside) {
          return null;
        }
        const side = MARKER + 2;
        const px = x.position(mark.x);
        const py = yAt(mark.y);
        return {
          x: px,
          y: py,
          shape: mark.shape ?? 'circle',
          side,
          places: (wide) => [
            { x: px - wide / 2, y: py - side / 2 - 2 - tall },
            { x: px + side / 2 + GAP / 2, y: py - tall / 2 },
            { x: px - wide / 2, y: py + side / 2 + 2 },
            { x: px - side / 2 - GAP / 2 - wide, y: py - tall / 2 },
          ],
        };
      },
      taken,
      plot,
      this.measure,
    );

    // The marks on the axis: a shape standing on it, with its label above.
    const axisLabelled = drawMarks(
      parts.axisMarks,
      AXIS_MARK,
      this.#axisMarks,
      (mark) => {
        const inside = mark.x >= lowX && mark.x <= highX;
        if (!inside) {
          return null;
        }
        const px = x.position(mark.x);
        return {
          x: px,
          y: bottom - MARKER / 2,
          shape: 'triangle',
          side: MARKER,
          places: (wide) => [
            { x: px - wide / 2, y: bottom - MARKER - 2 - tall },
            { x: px + MARKER / 2 + GAP / 2, y: bottom - tall - 1 },
            { x: px - MARKER / 2 - GAP / 2 - wide, y: bottom - tall - 1 },
          ],
        };
      },
      taken,
      plot,
      this.measure,
    );

    // The present moment: a line at it, or a tint over what is still to come.
    /** @type {Array<LabelRequest>} */
    const nowLabelled = [];
    const now = this.#now;
    const tint = nowShape(this.getAttribute('now-shape')) === 'tint';
    const ahead = now !== null && tint ? stillToCome(now, domainX, x.position) : null;
    show(parts.ahead, ahead !== null);
    if (now !== null && ahead) {
      const rect = parts.ahead.querySelector('rect');
      const edge = parts.ahead.querySelector('line');
      // The edge stands at the present, whichever way the axis runs.
      const at = x.position(now);
      if (rect) {
        set(rect, 'x', ahead.start.toFixed(1));
        set(rect, 'y', top);
        set(rect, 'width', (ahead.end - ahead.start).toFixed(1));
        set(rect, 'height', bottom - top);
      }
      if (edge) {
        set(edge, 'x1', at.toFixed(1));
        set(edge, 'x2', at.toFixed(1));
        set(edge, 'y1', top);
        set(edge, 'y2', bottom);
      }
    }
    const present = !tint && now !== null && now >= lowX && now <= highX;
    show(parts.now, present);
    if (present) {
      const at = x.position(now);
      const [line] = parts.now.querySelectorAll('line');
      if (line) {
        set(line, 'x1', at.toFixed(1));
        set(line, 'x2', at.toFixed(1));
        set(line, 'y1', top);
        set(line, 'y2', bottom);
      }
      for (const circle of parts.now.querySelectorAll('circle')) {
        set(circle, 'cx', at.toFixed(1));
        set(circle, 'cy', top);
      }
      const label = parts.now.querySelector('text');
      if (label) {
        text(label, this.getAttribute('now-label') ?? '');
        const request = this.measure.request(label, 'now', plot, (wide) => [
          { x: at + GAP / 2, y: top + 1 },
          { x: at - GAP / 2 - wide, y: top + 1 },
        ]);
        if (request) {
          nowLabelled.push(request);
        }
      }
    }

    // Every label on the plot takes the first of its places that is free of the
    // markers and of the labels before it: the lines' ends first, then the
    // marks, the present moment, the references and the ranges.
    this.measure.placeLabels(
      [
        ...endLabelled,
        ...markLabelled,
        ...axisLabelled,
        ...nowLabelled,
        ...referenceLabels,
        ...rangeLabels,
      ],
      taken,
    );

    this.drawCrosshair();
    this.data.fill();
    fillLegend(
      this,
      this.#listed.map((held, index) => ({
        id: held.series.id,
        label: held.series.label,
        ordinal: index + 1,
        kind: /** @type {const} */ ('line'),
      })),
    );
  }

  /**
   * @protected
   * @param {number} index
   * @returns {CrosshairPosition | null}
   */
  position(index) {
    const rows = this.#rowsNow();
    const row = rows[index];
    if (!row) {
      return null;
    }
    /** @type {Array<CrosshairEntry>} */
    const entries = [];
    const listed = this.#listed;
    row.points.forEach((point, column) => {
      const held = listed[column];
      if (point && held) {
        entries.push({ series: held.series, point });
      }
    });
    return { x: row.x, index, count: rows.length, entries };
  }

  /** @protected */
  positionCount() {
    return this.#rowsNow().length;
  }

  /** @protected */
  drawCrosshair() {
    const parts = this.parts;
    const x = this.#x;
    const y = this.#y;
    if (!parts || !x || !y) {
      return;
    }
    const position = this.cursor === null ? null : this.position(this.cursor);
    show(parts.crosshair, position !== null);
    if (!position) {
      return;
    }
    const at = x.position(position.x).toFixed(1);
    set(parts.crosshairLine, 'x1', at);
    set(parts.crosshairLine, 'x2', at);
    set(parts.crosshairLine, 'y1', Math.min(y.range[0], y.range[1]));
    set(parts.crosshairLine, 'y2', Math.max(y.range[0], y.range[1]));
    const markers = pool(parts.crosshairMarkers, position.entries.length, () =>
      svg('path', 'chart-marker'),
    );
    position.entries.forEach((entry, index) => {
      const marker = markers[index];
      if (!marker) {
        return;
      }
      const ordinal = this.#held.findIndex((held) => held.series === entry.series) + 1;
      set(marker, 'data-ordinal', ordinal);
      set(marker, 'data-series', entry.series.id);
      set(
        marker,
        'd',
        markerPath(
          entry.series.marker ?? markerShape(ordinal),
          x.position(entry.point.x),
          (this.#yAt ?? y.position)(entry.point.y),
          MARKER + 2,
        ),
      );
    });
  }

  /**
   * @protected
   * @param {CrosshairPosition} position
   */
  reading(position) {
    const values = position.entries.map(
      (entry) => `${entry.series.label} ${this.#formatY(entry.point.y)}`,
    );
    return [this.#readX(position.x), ...values].join(', ');
  }

  /**
   * @protected
   * @param {PointerEvent} event
   */
  point(event) {
    const parts = this.parts;
    const x = this.#x;
    if (!parts || !x) {
      return;
    }
    const rows = this.#rowsNow();
    const value = x.value(event.clientX - parts.svg.getBoundingClientRect().left);
    const index = nearestIndex(
      rows.map((row) => row.x),
      value,
    );
    this.move(index < 0 ? null : index);
  }

  #labels() {
    return this.#listed.map((held) => held.series.label);
  }

  /** The name of the marks' column of the table and the CSV; null for none. */
  get #marksLabel() {
    return this.getAttribute('marks-label');
  }

  /**
   * The rows of the table and the CSV: the positions, with the marks where
   * they have a column.
   *
   * @returns {ReadonlyArray<MarkedRow>}
   */
  #tableRows() {
    const rows = this.#rowsNow();
    if (this.#marksLabel === null) {
      return rows.map((row) => ({ ...row, marks: [] }));
    }
    return withMarks(rows, this.#marks, this.#listed.length, this.#reversed);
  }

  /**
   * The table: a head of the series' labels and a row per position.
   *
   * @protected
   */
  tableHead() {
    const marks = this.#marksLabel;
    return [
      this.getAttribute('x-label') ?? '',
      ...this.#labels(),
      ...(marks === null ? [] : [marks]),
    ];
  }

  /** @protected */
  tableRecords() {
    const marked = this.#marksLabel !== null;
    return this.#tableRows().map((row) => [
      this.#readX(row.x),
      ...row.points.map((point) => (point ? this.#formatY(point.y) : '')),
      ...(marked ? [row.marks.join(', ')] : []),
    ]);
  }

  /** The data as CSV: a position per record, a time as ISO 8601, the values as they are. */
  get csv() {
    const time = this.#time;
    const marks = this.#marksLabel;
    return csv(
      [this.getAttribute('x-label') ?? 'x', ...this.#labels(), ...(marks === null ? [] : [marks])],
      this.#tableRows().map((row) => [
        time ? new Date(row.x).toISOString() : row.x,
        ...row.points.map((point) => point?.y ?? null),
        ...(marks === null ? [] : [row.marks.join(', ')]),
      ]),
    );
  }
}
