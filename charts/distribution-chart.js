// `<distribution-chart>`: how a set of values is spread, drawn as an SVG in the
// light DOM and styled by `styles/charts.css`. The values are counted into bins
// of equal width across the horizontal axis and drawn as a histogram, a bar per
// bin, or with `shape="strip"` as a dot for each value, stacked in its bin.
// Statistics the page gives (a mean, a quantile) are marked across the plot
// with their labels, which keep clear of one another.
//
// Like the other charts it has a name and a description, a crosshair moved by
// the pointer or the keyboard from bin to bin and read into a status element,
// a `draw` event after each drawing, and the same data in the page's `<table>`
// and `<a download>` inside the element; it holds no words of its own, but for the CSV's `from`, `to` and
// `count` column names, which `from-label`, `to-label` and `count-label`
// replace. Nothing moves because data arrived: the picture's box is the
// stylesheet's and the gutter of the vertical axis' labels is as wide as the
// text of `reserve-y`. With `domainX` and `bins` given the bins stand still as
// values are appended, and only the counts change.
import { drawAxisX, drawAxisY, gutter, tickCountX, tickCountY } from './axis.js';
import { ChartElement } from './chart-element.js';
import { binCount, bins } from './distribution.js';
import { extent } from './extent.js';
import { picture } from './picture.js';
import { linearScale } from './scale.js';
import { keyed, pool, set, show, svg, text } from './svg.js';
import { csv } from './table.js';
import { niceDomain } from './ticks.js';

/** @import { Frame } from './chart-element.js' */
/** @import { Bin } from './distribution.js' */
/** @import { Box } from './labels.js' */
/** @import { Picture } from './picture.js' */
/** @import { Scale } from './scale.js' */
/** @import { Domain, Format, Statistic } from './series.js' */
/** @import { LabelRequest } from './text-measure.js' */

/**
 * Where the crosshair is: one of the bins.
 *
 * @typedef {object} BinPosition
 * @property {Bin} bin
 * @property {number} index
 * @property {number} count
 */

/**
 * @typedef {Picture & {
 *   clip: SVGRectElement,
 *   measureY: SVGTextElement,
 *   grid: SVGGElement,
 *   axisX: SVGGElement,
 *   axisY: SVGGElement,
 *   bars: SVGGElement,
 *   dots: SVGGElement,
 *   statistics: SVGGElement,
 *   crosshair: SVGRectElement,
 * }} Parts
 */

/** The widest dot, the gap between two bars and the gap by a label, in CSS pixels. */
const DOT = 10;
const BETWEEN = 2;
const GAP = 8;
const RESERVE_Y = '000000';

/** @extends {ChartElement<Parts, BinPosition>} */
export class DistributionChart extends ChartElement {
  static observedAttributes = [
    'label',
    'description',
    'shape',
    'bins',
    'reserve-y',
    'x-label',
    'from-label',
    'to-label',
    'count-label',
  ];

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'distribution-chart') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  /** @type {Array<number>} */
  #values = [];
  /** @type {ReadonlyArray<Statistic>} */
  #statistics = [];
  /** @type {Domain | null} */
  #domainX = null;
  /** @type {Domain | null} */
  #domainY = null;
  /** @type {Format} */
  #formatX = String;
  /** @type {Format} */
  #formatY = String;
  /** @type {Array<Bin> | null} */
  #bins = null;
  /** @type {Scale | null} */
  #x = null;
  /** @type {Box | null} */
  #plot = null;

  /**
   * The values whose spread is drawn.
   *
   * @returns {ReadonlyArray<number>}
   */
  get values() {
    return this.#values;
  }

  set values(value) {
    this.#values = [...value];
    this.cursor = null;
    this.changed();
  }

  /**
   * Adds values to those drawn.
   *
   * @param {...number} values
   */
  appendValues(...values) {
    this.#values.push(...values);
    this.changed();
  }

  /** Values marked across the plot with their labels, where they are on the axis. */
  get statistics() {
    return this.#statistics;
  }

  set statistics(value) {
    this.#statistics = value;
    this.frames.request();
  }

  /** The horizontal axis' ends, which the bins divide; null for nice ends around the values. */
  get domainX() {
    return this.#domainX;
  }

  set domainX(value) {
    this.#domainX = value;
    this.changed();
  }

  /**
   * The vertical axis' ends, in values to a bin; null for zero to a nice end
   * above the fullest.
   */
  get domainY() {
    return this.#domainY;
  }

  set domainY(value) {
    this.#domainY = value;
    this.frames.request();
  }

  /** How a value reads, on the axis, in the table and at the crosshair. */
  get formatX() {
    return this.#formatX;
  }

  set formatX(value) {
    this.#formatX = value;
    this.changed();
  }

  /** How a number of values reads. */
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
    const made = picture(this, 'distribution-chart');
    const clipPath = svg('clipPath');
    clipPath.id = `${made.id}-clip`;
    const clip = svg('rect');
    clipPath.append(clip);
    const measureY = svg('text', 'chart-measure');
    set(measureY, 'aria-hidden', 'true');
    const parts = {
      ...made,
      clip,
      measureY,
      grid: svg('g', 'chart-grid'),
      axisX: svg('g', 'chart-axis chart-axis-x'),
      axisY: svg('g', 'chart-axis chart-axis-y'),
      bars: svg('g', 'chart-bars'),
      dots: svg('g', 'chart-dots'),
      statistics: svg('g', 'chart-statistics'),
      crosshair: svg('rect', 'chart-crosshair-band'),
    };
    for (const group of [parts.grid, parts.axisX, parts.axisY]) {
      set(group, 'aria-hidden', 'true');
    }
    show(parts.crosshair, false);
    made.svg.append(
      clipPath,
      measureY,
      parts.crosshair,
      parts.grid,
      parts.axisX,
      parts.axisY,
      parts.bars,
      parts.dots,
      parts.statistics,
    );
    return parts;
  }

  /**
   * The data or how it reads changed: the bins, the table and the CSV are out
   * of date.
   *
   * @protected
   */
  changed() {
    this.#bins = null;
    super.changed();
  }

  /** The bins of the values as they are: across the domain given, or nice ends around them. */
  #binsNow() {
    if (this.#bins) {
      return this.#bins;
    }
    const finite = this.#values.filter((value) => Number.isFinite(value));
    const wanted = Number(this.getAttribute('bins'));
    const count = wanted >= 1 ? Math.floor(wanted) : binCount(finite.length);
    const span = extent(finite);
    const domain = this.#domainX ?? (span ? niceDomain(span[0], span[1], count) : null);
    this.#bins = domain
      ? bins(finite, Math.min(domain[0], domain[1]), Math.max(domain[0], domain[1]), count)
      : [];
    return this.#bins;
  }

  /**
   * @protected
   * @param {Parts} parts
   * @param {Frame} frame
   */
  render(parts, { width, font, top, bottom }) {
    const left = gutter(parts.measureY, this.getAttribute('reserve-y') ?? RESERVE_Y, this.measure);
    const right = Math.max(left + 1, width - GAP);
    /** @type {Box} */
    const plot = { x: left, y: top, width: right - left, height: bottom - top };
    this.#plot = plot;
    set(parts.clip, 'x', left);
    set(parts.clip, 'y', top);
    set(parts.clip, 'width', right - left);
    set(parts.clip, 'height', bottom - top);

    const held = this.#binsNow();
    const first = held[0];
    const last = held.at(-1);
    const x = linearScale(first && last ? [first.from, last.to] : [0, 1], [left, right]);
    this.#x = x;
    const fullest = Math.max(0, ...held.map((bin) => bin.count));
    const countY = tickCountY(top, bottom, font);
    const domainY = this.#domainY ?? niceDomain(0, Math.max(1, fullest), countY);
    const y = linearScale(domainY, [bottom, top]);
    const strip = this.getAttribute('shape') === 'strip';

    // The vertical axis counts the values of a bin; a strip's dots are counted as they are.
    const ticksY = held.length > 0 && !strip ? y.ticks(countY).filter(Number.isInteger) : [];
    drawAxisY(parts, ticksY, y, this.#formatY, left, right, font);

    // The horizontal axis: nice values across the bins, inside the picture and apart.
    const countX = tickCountX(left, right, font);
    const ticksX = held.length > 0 ? x.ticks(countX) : [];
    drawAxisX(
      parts.axisX,
      ticksX.map((tick) => ({ value: this.#formatX(tick), at: x.position(tick) })),
      width,
      bottom,
      font,
      this.measure,
    );

    // The bins: a bar each, or a dot for each of a bin's values, stacked from the axis.
    show(parts.bars, !strip);
    show(parts.dots, strip);
    const wide = held.length === 0 ? 0 : (right - left) / held.length;
    if (strip) {
      const side = Math.max(
        1,
        Math.min(DOT, wide - BETWEEN, fullest === 0 ? DOT : (bottom - top) / fullest),
      );
      const total = held.reduce((sum, bin) => sum + bin.count, 0);
      const dots = pool(parts.dots, total, () => svg('circle', 'chart-marker'));
      let drawn = 0;
      held.forEach((bin, index) => {
        for (let level = 0; level < bin.count; level += 1) {
          const dot = dots[drawn];
          drawn += 1;
          if (!dot) {
            continue;
          }
          set(dot, 'cx', (left + wide * (index + 0.5)).toFixed(1));
          set(dot, 'cy', (bottom - side * (level + 0.5)).toFixed(1));
          set(dot, 'r', (Math.max(1, side - 1) / 2).toFixed(1));
        }
      });
    } else {
      const bars = pool(parts.bars, held.length, () => svg('rect', 'chart-bar'));
      held.forEach((bin, index) => {
        const bar = bars[index];
        if (!bar) {
          return;
        }
        const at = y.position(bin.count);
        show(bar, bin.count > 0);
        set(bar, 'x', (left + wide * index + BETWEEN / 2).toFixed(1));
        set(bar, 'width', Math.max(1, wide - BETWEEN).toFixed(1));
        set(bar, 'y', Math.min(at, bottom).toFixed(1));
        set(bar, 'height', Math.abs(bottom - at).toFixed(1));
        set(bar, 'clip-path', `url(#${parts.id}-clip)`);
      });
    }

    // The statistics: a line across the plot at each, and its label beside the line's top.
    const low = Math.min(x.domain[0], x.domain[1]);
    const high = Math.max(x.domain[0], x.domain[1]);
    /** @type {Array<LabelRequest>} */
    const requests = [];
    const groups = keyed(
      parts.statistics,
      this.#statistics.map((statistic) => statistic.id),
      () => {
        const group = svg('g', 'chart-statistic');
        group.append(svg('line'), svg('text'));
        return group;
      },
    );
    this.#statistics.forEach((statistic, index) => {
      const group = groups[index];
      const line = group?.querySelector('line');
      const label = group?.querySelector('text');
      if (!group || !line || !label) {
        return;
      }
      set(group, 'data-statistic', statistic.id);
      text(label, statistic.label);
      const inside = held.length > 0 && statistic.x >= low && statistic.x <= high;
      show(group, inside);
      if (!inside) {
        return;
      }
      const at = x.position(statistic.x);
      set(line, 'x1', at.toFixed(1));
      set(line, 'x2', at.toFixed(1));
      set(line, 'y1', top);
      set(line, 'y2', bottom);
      const request = this.measure.request(label, 'statistic', plot, (span) => [
        { x: at + GAP / 2, y: top + 1 },
        { x: at - GAP / 2 - span, y: top + 1 },
      ]);
      if (request) {
        requests.push(request);
      }
    });
    this.measure.placeLabels(requests, []);

    this.drawCrosshair();
    this.data.fill();
  }

  /**
   * @protected
   * @param {number} index
   * @returns {BinPosition | null}
   */
  position(index) {
    const held = this.#binsNow();
    const bin = held[index];
    return bin ? { bin, index, count: held.length } : null;
  }

  /** @protected */
  positionCount() {
    return this.#binsNow().length;
  }

  /** @protected */
  drawCrosshair() {
    const parts = this.parts;
    const x = this.#x;
    const plot = this.#plot;
    if (!parts || !x || !plot) {
      return;
    }
    const position = this.cursor === null ? null : this.position(this.cursor);
    show(parts.crosshair, position !== null);
    if (!position) {
      return;
    }
    const from = x.position(position.bin.from);
    const to = x.position(position.bin.to);
    set(parts.crosshair, 'x', Math.min(from, to).toFixed(1));
    set(parts.crosshair, 'width', Math.abs(to - from).toFixed(1));
    set(parts.crosshair, 'y', plot.y);
    set(parts.crosshair, 'height', plot.height);
  }

  /**
   * A bin as it reads: its two ends with a dash between.
   *
   * @param {Bin} bin
   */
  #readBin(bin) {
    return `${this.#formatX(bin.from)}–${this.#formatX(bin.to)}`;
  }

  /**
   * @protected
   * @param {BinPosition} position
   */
  reading(position) {
    return `${this.#readBin(position.bin)}, ${this.#formatY(position.bin.count)}`;
  }

  /**
   * @protected
   * @param {PointerEvent} event
   */
  point(event) {
    const parts = this.parts;
    const plot = this.#plot;
    const count = this.#binsNow().length;
    if (!parts || !plot || count === 0) {
      return;
    }
    const across = (event.clientX - parts.svg.getBoundingClientRect().left - plot.x) / plot.width;
    this.move(Math.min(count - 1, Math.max(0, Math.floor(across * count))));
  }

  /**
   * The table: a row per bin.
   *
   * @protected
   */
  tableHead() {
    return [this.getAttribute('x-label') ?? '', this.getAttribute('count-label') ?? ''];
  }

  /** @protected */
  tableRecords() {
    return this.#binsNow().map((bin) => [this.#readBin(bin), this.#formatY(bin.count)]);
  }

  /** The bins as CSV: a bin per record, with its two ends and the number of values in it. */
  get csv() {
    return csv(
      [
        this.getAttribute('from-label') ?? 'from',
        this.getAttribute('to-label') ?? 'to',
        this.getAttribute('count-label') ?? 'count',
      ],
      this.#binsNow().map((bin) => [bin.from, bin.to, bin.count]),
    );
  }
}
