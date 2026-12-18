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
// way. A vertical axis left to the data spans the values and the references,
// widened to the nice steps of `ticks.js` in as many parts as the picture's
// height has room for, so a reference at zero keeps zero in view. `limitY`
// keeps a vertical axis left to the data inside two values, so one far value
// does not flatten the rest. `axisMarks` marks positions on the horizontal
// axis itself, each with its label. The page's
// `<ul class="chart-legend">` inside the element is filled with an entry for
// each series, drawn as its line is. The picture has a name and a description,
// a crosshair moved by the pointer or the keyboard (the arrow keys by one
// position, Page Up and Page Down by a tenth, Home and End; Escape puts it
// away) whose reading is written to a status element, and, where the page puts
// a `<table>` and an `<a download>` inside the element, the same data as a
// table and as CSV, each kept up to date, or filled as the disclosure inside
// the element that holds it opens; with `marks-label` they have a column of
// that name, which names the marks at each position. A point appended at the
// end of the positions adds its row to the table and its record to the CSV and
// leaves the others as they are; data set anew, a point that comes before the
// last position and an axis turned round fill them whole. A mark whose
// `drawLabel` is false is drawn without its label, which the table alone
// gives. A series whose `listed` is false is drawn and named nowhere else: not
// in the table, the CSV, the legend or at the crosshair. A point whose `y` is
// null, or a number that is not finite, is a gap: the series' line and its
// area stop at the value before it and start again at the value after it, a
// value alone between two gaps is a dash, and the gap's position has a row of
// the table, a record of the CSV and a place the crosshair stops at, each with
// no value of the series; the crosshair's position names the series that have
// a gap there, for a page that says so in its own words.
//
// With `extentX` the horizontal axis is a view a person moves between the ends
// of that extent. The picture then sits in a scroller the browser scrolls
// sideways, by a finger's swipe and what follows it, a wheel, a trackpad or the
// scroll bar; it stays where it is inside the scroller and is drawn again for
// where the scroller is, and a swipe up or down scrolls the page. From the
// keyboard the view follows the crosshair: a position outside the view brings
// the view to it, the first and the last take it to its start and its end, and
// a crosshair that is away first goes to the last position in view. A finger's
// drag moves the view, so its tap moves the crosshair, which keeps its position
// as the view moves and is not drawn outside it. Each move a person makes is
// told in a `view` event, with the axis' ends and whether the view is at the
// start or the end of its extent. The page reads the view from `domainX` and
// moves it by setting `domainX`, which is told to no one, and the chart never
// moves it itself, not as points are appended and not as the extent changes
// around it. A page that sets the view while a move is under way takes it from
// that move: what is left of the move, such as what carries on after a swipe,
// is told to no one and moves nothing; a finger put on the scroller, or a
// scroll that comes after a pause, is a move of its own. Only what is in view is drawn, cut at the plot's edges; a vertical
// axis left to the data spans all of it, and the table and the CSV hold it all.
//
// The element holds no words of its own: the page gives the name, the
// description, the series' labels and the formats. Data is set through
// properties; `appendPoints` adds points to a series already drawn, and every
// change is drawn once, in the next animation frame. Each drawing is told in a
// `draw` event, once the picture, the table and the legend are as that frame
// leaves them.
//
// Nothing moves because data arrived. The picture's box is the stylesheet's,
// whatever is in it, and the plot's edges inside it do not depend on the data:
// the gutter of the vertical axis' labels is as wide as the text of
// `reserve-y`, and the gutter of the end labels as wide as the text of
// `reserve-end`, each a sample of the longest label the page expects (a default
// of a few figures stands in for either). An end label is its series' name and
// its value, on one line; where a gutter as wide as `reserve-end` would take
// more than a quarter of the picture's width, the value is set under the name,
// and the gutter is as wide as the longer part of `reserve-end`, before its
// last space or after it, so a narrow chart keeps its plot. A label longer than
// its gutter overflows it and moves nothing. With `domainX` and `domainY` given the axes
// stand still as points are appended; left to the data they change inside the
// same plot. Before any data the picture is the same box, with no axis of a
// domain it was not given, and `aria-busy="true"` on the element marks it as
// loading.
import { clipPlot, drawAxisX, drawAxisY, gutter, tickCountX, tickCountY } from './axis.js';
import { ChartElement } from './chart-element.js';
import { downsample } from './downsample.js';
import { extent } from './extent.js';
import { valued } from './gap.js';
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
import { Scroller } from './scroller.js';
import { keyed, pool, set, show, svg, text } from './svg.js';
import { addPoint, csv, csvRecord, rowsOf, withMarks } from './table.js';
import { niceDomain } from './ticks.js';
import { timeInterval, timeTickFormat } from './time-ticks.js';
import {
  entryIndex,
  offsetAt,
  pointsInView,
  revealed,
  track,
  travel,
  viewAt,
  viewEnds,
} from './view.js';

/** @import { Frame } from './chart-element.js' */
/** @import { Box } from './labels.js' */
/** @import { MarkKind } from './marks.js' */
/** @import { Picture } from './picture.js' */
/** @import { Scale } from './scale.js' */
/**
 * @import {
 *   AxisMark,
 *   Domain,
 *   Format,
 *   Mark,
 *   Point,
 *   Range,
 *   Reference,
 *   Series,
 *   ValuedPoint,
 * } from './series.js'
 */
/** @import { Row } from './table.js' */
/** @import { LabelRequest } from './text-measure.js' */
/** @import { Track } from './view.js' */

/**
 * A series' point under the crosshair.
 *
 * @typedef {object} CrosshairEntry
 * @property {Series} series
 * @property {ValuedPoint} point
 */

/**
 * Where the crosshair is: one of the positions the series have a value or a
 * gap at.
 *
 * @typedef {object} CrosshairPosition
 * @property {number} x
 * @property {number} index The position's place among all of them, from zero.
 * @property {number} count How many positions there are.
 * @property {ReadonlyArray<CrosshairEntry>} entries The series that have a
 *   value here, in the chart's order.
 * @property {ReadonlyArray<Series>} gaps The series that have a gap here, in
 *   the chart's order.
 */

/**
 * Where a person moved the view to: what the `view` event carries.
 *
 * @typedef {object} ViewMove
 * @property {Domain} domainX The horizontal axis' ends as they now are.
 * @property {boolean} atStart Whether the view is at the start of its extent:
 *   the extent's end on the side of the axis' first end.
 * @property {boolean} atEnd Whether the view is at the end of its extent.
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
/**
 * The gutters' widths where the page reserves none: these many figures, and
 * for an end label as many again for its name.
 */
const RESERVE_Y = '000000';
const RESERVE_END = '000000 000000';
/**
 * The most of the picture's width the end labels' gutter takes with each label
 * on one line; past it, a label's value is set under its name.
 */
const BESIDE = 0.25;
/**
 * The farthest a scroller is trusted to move, in CSS pixels: an engine lays out
 * no box wider than some tens of millions of them.
 */
const TRAVEL = 8_000_000;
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
  /** @type {Domain | null} */
  #extentX = null;
  /** @type {Scroller | null} */
  #scroller = null;
  /**
   * How the scroller's position stands for the view, as of the last time the
   * chart put the scroller where the view is.
   *
   * @type {Track | null}
   */
  #track = null;
  /** Whether the view was put where it is since the scroller was: by the page, or by a key. */
  #placed = false;
  /** The plot's width the track was made for. */
  #plotWidth = 0;
  /** @type {Format | null} */
  #formatX = null;
  /** @type {Format} */
  #formatY = String;
  /** @type {Format | null} */
  #formatTickX = null;
  /** @type {Map<string, Drawn>} */
  #drawn = new Map();
  /**
   * The positions the listed series have values at, in the axis' order, once
   * asked for; a point appended at their end is added to them.
   *
   * @type {Array<Row> | null}
   */
  #rows = null;
  /**
   * The table's rows where it names the marks, kept as the positions are: the
   * positions, and a row for each mark that is at none of them.
   *
   * @type {Array<Row> | null}
   */
  #marked = null;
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
    this.cursor = null;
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
   * backwards; null for what the series span. With `extentX` they are the
   * view: where a person moved them to, or where the page last put them.
   */
  get domainX() {
    return this.#domainX;
  }

  set domainX(value) {
    const reversed = this.#reversed;
    this.#domainX = value;
    this.#placed = true;
    // The positions are in the axis' order, and are the same until it turns
    // round: then the table and the CSV are in the other order too.
    if (this.#reversed !== reversed) {
      this.#rows = null;
      this.changed();
    }
    this.frames.request();
  }

  /**
   * The ends a person may move the horizontal axis between, in either order;
   * null, as it is where none is given, for an axis that stays where the page
   * puts it. With it `domainX` is a view of the extent: a person moves it by
   * scrolling the picture sideways, and by moving the crosshair beyond it from
   * the keyboard, and each move is told in a `view` event. The page moves it
   * by setting `domainX`, which is told to no one, and the chart never moves
   * it itself: not as points are appended, and not as the extent changes
   * around it.
   */
  get extentX() {
    return this.#extentX;
  }

  set extentX(value) {
    this.#extentX = value;
    if (value) {
      this.#scroller?.attach();
    } else {
      this.#scroller?.detach();
      this.#track = null;
    }
    this.frames.request();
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
   * them, only their segments are added to the line already drawn, and where
   * they come at the end of the positions, only their rows to the table and
   * their records to the CSV.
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
    const column = listed.indexOf(held);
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
      // A series the table does not name adds no row; a gap adds one as a value does.
      if (column >= 0 && Number.isFinite(point.x)) {
        this.#appended(point, column, listed.length);
      }
    }
    this.frames.request();
  }

  /**
   * A point was appended to the listed series in column `column`, of `count`:
   * at the end of the positions it joins them, and the table and the CSV are
   * out of date from its row on. Anywhere else, the positions are made anew
   * and the table and the CSV filled whole.
   *
   * @param {Point} point
   * @param {number} column
   * @param {number} count
   */
  #appended(point, column, count) {
    const reversed = this.#reversed;
    const position = this.#rows ? addPoint(this.#rows, point, column, count, reversed) : -1;
    if (position < 0) {
      this.#rows = null;
      this.changed();
      return;
    }
    if (this.#marksLabel === null) {
      this.data.staleFrom(position);
      return;
    }
    // A mark at no position has a row of its own, which a point comes before, after or into.
    const row = this.#marked ? addPoint(this.#marked, point, column, count, reversed) : -1;
    if (row < 0) {
      this.changed();
    } else {
      this.data.staleFrom(row);
    }
  }

  /**
   * The data or how it reads changed as a whole: the table's rows are made
   * anew, as the table and the CSV are filled.
   *
   * @protected
   */
  changed() {
    this.#marked = null;
    super.changed();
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
    this.#scroller = new Scroller(made.svg, {
      scrolled: () => this.#scrolled(),
      // The scroller is put where the view is once nobody is moving it.
      settled: () => this.frames.request(),
    });
    if (this.#extentX) {
      this.#scroller.attach();
    }
    // A finger's drag moves the view, so its tap is what moves the crosshair.
    made.svg.addEventListener('click', (event) => {
      if (this.#extentX) {
        this.point(event);
      }
    });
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

  disconnectedCallback() {
    super.disconnectedCallback();
    // Out of the document a scroller loses its place: it is put where the view is once it is back.
    this.#scroller?.rest();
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

  /**
   * The view a person may move, and the extent they may move it in; null
   * where the page gave no extent, or no axis to move in it.
   *
   * @returns {{ view: Domain, extent: Domain } | null}
   */
  get #movable() {
    const view = this.#domainX;
    const extent = this.#extentX;
    if (!view || !extent || view[0] === view[1] || !Number.isFinite(view[1] - view[0])) {
      return null;
    }
    return { view, extent };
  }

  /**
   * Puts the scroller where the view is, the plot `plot` pixels wide. While a
   * person is moving the scroller it stays where it is under their hand, and
   * is only made as long as the extent now asks.
   *
   * @param {number} plot
   */
  #place(plot) {
    const scroller = this.#scroller;
    const movable = this.#movable;
    if (!scroller || !movable) {
      scroller?.lengthen(0);
      this.#track = null;
      return;
    }
    const along = travel(movable.view, movable.extent);
    const held = scroller.moving && !this.#placed && plot === this.#plotWidth ? this.#track : null;
    const on = held ?? track(movable.view, along, plot, TRAVEL);
    this.#track = on;
    this.#plotWidth = plot;
    this.#placed = false;
    scroller.lengthen(offsetAt(on, along.end));
    if (!held) {
      scroller.scrollTo(offsetAt(on, movable.view[0]));
    }
  }

  /** A person moved the scroller: the view is where it stands for. */
  #scrolled() {
    const scroller = this.#scroller;
    const movable = this.#movable;
    if (!scroller || !movable || !this.#track) {
      return;
    }
    this.#moveView(
      viewAt(
        movable.view,
        travel(movable.view, movable.extent),
        this.#track,
        scroller.offset,
        scroller.length,
      ),
    );
  }

  /**
   * Moves the view as a person asked, and tells the page.
   *
   * @param {Domain} view
   */
  #moveView(view) {
    const extent = this.#extentX;
    if (!extent || !this.#domainX || view[0] === this.#domainX[0]) {
      return;
    }
    this.#domainX = view;
    this.frames.request();
    /** @type {ViewMove} */
    const detail = { domainX: view, ...viewEnds(view, extent) };
    this.dispatchEvent(new CustomEvent('view', { bubbles: true, detail }));
  }

  /**
   * A finger lifted from a view a person moves leaves the crosshair where its
   * tap put it.
   *
   * @protected
   * @param {PointerEvent} event
   */
  left(event) {
    if (this.#extentX && event.pointerType !== 'mouse') {
      return;
    }
    super.left(event);
  }

  /**
   * A crosshair that is away first goes to the last position in view, where a
   * person moves the view.
   *
   * @protected
   */
  entry() {
    const movable = this.#movable;
    if (!movable) {
      return undefined;
    }
    return entryIndex(
      this.#rowsNow().map((row) => row.x),
      movable.view,
    );
  }

  /**
   * A key moved the crosshair: the view moves the least that shows it, and to
   * its start or its end with the first or the last position.
   *
   * @protected
   * @param {number | null} index
   */
  keyed(index) {
    const movable = this.#movable;
    if (!movable || index === null) {
      return;
    }
    const rows = this.#rowsNow();
    const row = rows[index];
    if (!row) {
      return;
    }
    // The positions run from the picture's left to its right, as the view does from its start.
    const edge = index === rows.length - 1 ? 1 : index === 0 ? -1 : 0;
    const view = revealed(movable.view, travel(movable.view, movable.extent), row.x, edge);
    if (view[0] !== movable.view[0]) {
      this.#placed = true;
      this.#moveView(view);
    }
  }

  /** The series the table, the CSV, the legend and the crosshair name, in the chart's order. */
  get #listed() {
    return this.#held.filter((held) => held.series.listed !== false);
  }

  /**
   * The positions the listed series have a value or a gap at, from the
   * picture's left to its right.
   */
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
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'medium',
      ...(timeZone === undefined ? {} : { timeZone }),
    }).format(value);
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
        // The end label: the series' name and its last value, with a space between.
        const label = svg('text', 'chart-end-label');
        label.append(
          svg('tspan', 'chart-end-name'),
          document.createTextNode(''),
          svg('tspan', 'chart-end-value'),
        );
        group.append(
          svg('path', 'chart-area'),
          svg('path', 'chart-line'),
          svg('path', 'chart-marker'),
          label,
        );
        return group;
      },
    );
    // An end label is its series' name and its value on one line, in a gutter
    // as wide as `reserve-end`. Where that gutter would take more than its
    // share of the picture, the value is set under the name, and the gutter is
    // as wide as the longer of the reserve's two parts, before its last space
    // and after it.
    const reserveEnd = this.getAttribute('reserve-end') ?? RESERVE_END;
    const reserved = (/** @type {string} */ sample) => {
      text(parts.measureEnd, sample);
      return Math.ceil(this.measure.widthOf(parts.measureEnd, `end:${sample}`)) + MARKER + GAP;
    };
    const split = reserveEnd.lastIndexOf(' ');
    const beside = endLabels ? reserved(reserveEnd) : MARKER;
    const stacked = endLabels && split > 0 && beside > width * BESIDE;
    const right = stacked
      ? Math.max(reserved(reserveEnd.slice(0, split)), reserved(reserveEnd.slice(split + 1)))
      : beside;
    const ends = this.#held.map((held, index) => {
      const group = groups[index];
      const label = group?.querySelector('text');
      const name = label?.querySelector('.chart-end-name');
      const space = name?.nextSibling;
      const value = label?.querySelector('.chart-end-value');
      const last = held.points.findLast(valued);
      if (
        !group ||
        !label ||
        !(name instanceof SVGTSpanElement) ||
        !(value instanceof SVGTSpanElement) ||
        !(space instanceof Text)
      ) {
        return null;
      }
      set(group, 'data-series', held.series.id);
      set(group, 'data-ordinal', index + 1);
      const shown = endLabels && last !== undefined;
      text(name, shown ? held.series.label : '');
      space.data = shown ? ' ' : '';
      text(value, shown && last ? this.#formatY(last.y) : '');
      // On one line the value follows the name; stacked, each line is placed.
      if (!stacked) {
        for (const line of [name, value]) {
          set(line, 'x', null);
          set(line, 'y', null);
        }
      }
      return { group, label, lines: stacked ? [name, value] : [], last, ordinal: index + 1 };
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
    this.#place(plotRight - left);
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
      // Of a view a person moves, only the points the view's line passes through.
      const within = this.#extentX ? pointsInView(held.points, domainX) : held.points;
      const points = downsample(within, columns, domainX[0], domainX[1]);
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
      const high = tall * Math.max(1, end.lines.length);
      const request = this.measure.request(
        end.label,
        'end',
        { x: left, y: 0, width: width - left, height: bottom },
        (wide) => [
          { x: after, y: py - high / 2 },
          { x: after, y: py - high - 2 },
          { x: after, y: py + 2 },
          { x: px - MARKER / 2 - GAP / 2 - wide, y: py - high / 2 },
        ],
        end.lines,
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
    /** @type {Array<Series>} */
    const gaps = [];
    const listed = this.#listed;
    row.points.forEach((point, column) => {
      const held = listed[column];
      if (!point || !held) {
        return;
      }
      if (valued(point)) {
        entries.push({ series: held.series, point });
      } else {
        gaps.push(held.series);
      }
    });
    return { x: row.x, index, count: rows.length, entries, gaps };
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
    // A view that moved away from the crosshair's position leaves it undrawn.
    const [first, second] = x.domain;
    const seen =
      position !== null &&
      (!this.#extentX ||
        (position.x >= Math.min(first, second) && position.x <= Math.max(first, second)));
    show(parts.crosshair, seen);
    if (!position || !seen) {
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
    // Where a finger's drag moves the view, the crosshair goes where it taps.
    if (this.#extentX && event.type === 'pointermove' && event.pointerType !== 'mouse') {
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
   * @returns {ReadonlyArray<Row>}
   */
  #tableRows() {
    const rows = this.#rowsNow();
    if (this.#marksLabel === null) {
      return rows;
    }
    this.#marked ??= withMarks(rows, this.#marks, this.#listed.length, this.#reversed);
    return this.#marked;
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

  /**
   * @protected
   * @param {number} [from]
   */
  tableRecords(from = 0) {
    const marked = this.#marksLabel !== null;
    return this.#tableRows()
      .slice(from)
      .map((row) => [
        this.#readX(row.x),
        ...row.points.map((point) => (valued(point) ? this.#formatY(point.y) : '')),
        ...(marked ? [row.marks?.join(', ') ?? ''] : []),
      ]);
  }

  /** The CSV's header: the names of its columns. */
  #csvHead() {
    const marks = this.#marksLabel;
    return [
      this.getAttribute('x-label') ?? 'x',
      ...this.#labels(),
      ...(marks === null ? [] : [marks]),
    ];
  }

  /**
   * The CSV's rows from the `from`th on: a position per record, a time as ISO
   * 8601, the values as they are.
   *
   * @param {number} from
   */
  #csvRows(from) {
    const time = this.#time;
    const marked = this.#marksLabel !== null;
    return this.#tableRows()
      .slice(from)
      .map((row) => [
        time ? new Date(row.x).toISOString() : row.x,
        ...row.points.map((point) => (valued(point) ? point.y : null)),
        ...(marked ? [row.marks?.join(', ') ?? ''] : []),
      ]);
  }

  /** The data as CSV: a position per record, a time as ISO 8601, the values as they are. */
  get csv() {
    return csv(this.#csvHead(), this.#csvRows(0));
  }

  /**
   * @protected
   * @param {number} from
   */
  csvRecords(from) {
    const rows = this.#csvRows(Math.max(0, from - 1)).map(csvRecord);
    return from === 0 ? [csvRecord(this.#csvHead()), ...rows] : rows;
  }
}
