/**
 * @typedef {object} GaugeSegment One arc of the ring in segments.
 * @property {string} state A word the arc is colored by, carried as its
 *   `data-state`: its color is the property `--segment-gauge-<state>`.
 *   `positive`, `caution` and `off` have colors of their own, and a page gives
 *   any other its color.
 * @property {number} fraction How far the arc's fill runs, from 0 to 1.
 */

/**
 * @typedef {object} GaugeReading The ring as one value from 0 to 1.
 * @property {number} mark Where the tick stands.
 * @property {number | null} value Where the knob stands, or null where no value
 *   is known.
 */

const NAMESPACE = 'http://www.w3.org/2000/svg';
/** The ring's radius in its 100 by 100 drawing, centered at 50, 50. */
const RADIUS = 40;
/** The gap between two of the ring's segments, in degrees. */
const GAP = 14;
/** What the whole range from 0 to 1 spans, short of a turn so its ends never meet. */
const SPAN = 359;

/**
 * The point of the ring at `degrees` clockwise from its top, `radius` from its
 * center.
 *
 * @param {number} degrees
 * @param {number} [radius]
 * @returns {[number, number]}
 */
function pointAt(degrees, radius = RADIUS) {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return [50 + radius * Math.cos(radians), 50 + radius * Math.sin(radians)];
}

/**
 * The point of the ring at `degrees` clockwise from its top, as a path writes it.
 *
 * @param {number} degrees
 */
function pathPoint(degrees) {
  return pointAt(degrees)
    .map((value) => value.toFixed(2))
    .join(' ');
}

/**
 * The path of an arc of the ring, from `from` to `to` degrees clockwise from
 * its top.
 *
 * @param {number} from
 * @param {number} to
 */
function arcPath(from, to) {
  const large = to - from > 180 ? 1 : 0;
  return `M ${pathPoint(from)} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${pathPoint(to)}`;
}

/**
 * Where a value from 0 to 1 stands on the ring, in degrees from its top; a value
 * outside the range stands at its nearer end.
 *
 * @param {number} value
 */
function degreesOf(value) {
  return Math.min(1, Math.max(0, value)) * SPAN;
}

/**
 * A part of the drawing, with its class and attributes.
 *
 * @param {string} name
 * @param {string} part
 * @param {Record<string, string>} [attributes]
 */
function drawn(name, part, attributes = {}) {
  const element = document.createElementNS(NAMESPACE, name);
  element.setAttribute('class', `segment-gauge-${part}`);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

/**
 * Set an element's text, only where it changed. Text the element already holds
 * as its one node is written into that node, which changes no list of children
 * and so leaves the page's styles as they are.
 *
 * @param {Element} element
 * @param {string} value
 */
function textOf(element, value) {
  const node = element.firstChild;
  if (node instanceof Text && node === element.lastChild && value !== '') {
    if (node.data !== value) {
      node.data = value;
    }
    return;
  }
  if (element.textContent !== value) {
    element.textContent = value;
  }
}

/**
 * A ring gauge. `<segment-gauge>` draws a ring in SVG with a word at its center
 * and a note beneath it, in one of two modes. In segments, the ring is cut into
 * equal arcs from its top clockwise with a gap between each two, each arc a
 * track and a fill that runs from its start as far as its `fraction`, colored by
 * its `state`. As a value, the ring is the whole range from 0 to 1 from its top
 * clockwise, with a tick at its `mark`, a knob at its `value` and an arc between
 * them, in the state `up` where the value stands at or above the mark and `down`
 * where it stands below. It is a picture, hidden from assistive technology: the
 * control or the words around it say what it shows.
 */
export class SegmentGauge extends HTMLElement {
  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'segment-gauge') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  #internals = this.attachInternals();
  /** @type {ReadonlyArray<GaugeSegment>} */
  #segments = [];
  /** @type {GaugeReading | null} */
  #reading = null;
  #center = '';
  #note = '';
  /** What the ring was last drawn from, so the same ring is not drawn again. */
  #drawn = '';
  /** @type {SVGElement | null} */
  #ring = null;
  /** @type {SVGElement | null} */
  #centerText = null;
  /** @type {SVGElement | null} */
  #noteText = null;

  /** The ring's arcs, each `{ state, fraction }`, drawn while no reading is set. */
  get segments() {
    return this.#segments;
  }

  set segments(segments) {
    this.#segments = segments;
    this.#draw();
  }

  /** The ring as a value, `{ mark, value }`, which stands over the segments while set. */
  get reading() {
    return this.#reading;
  }

  set reading(reading) {
    this.#reading = reading;
    this.#draw();
  }

  /** The words at the ring's center. */
  get center() {
    return this.#center;
  }

  set center(words) {
    this.#center = words;
    this.#words();
  }

  /** The words beneath the center. */
  get note() {
    return this.#note;
  }

  set note(words) {
    this.#note = words;
    this.#words();
  }

  connectedCallback() {
    if (!this.#ring) {
      const picture = document.createElementNS(NAMESPACE, 'svg');
      picture.setAttribute('viewBox', '0 0 100 100');
      picture.setAttribute('aria-hidden', 'true');
      this.#ring = drawn('g', 'ring');
      this.#centerText = drawn('text', 'center', { x: '50', y: '50' });
      this.#noteText = drawn('text', 'note', { x: '50', y: '70' });
      picture.append(this.#ring, this.#centerText, this.#noteText);
      this.replaceChildren(picture);
    }
    this.#drawn = '';
    this.#draw();
    this.#words();
  }

  #words() {
    if (this.#centerText) {
      textOf(this.#centerText, this.#center);
    }
    if (this.#noteText) {
      textOf(this.#noteText, this.#note);
    }
  }

  /**
   * @param {string} state
   * @param {boolean} on
   */
  #state(state, on) {
    if (on) {
      this.#internals.states.add(state);
    } else {
      this.#internals.states.delete(state);
    }
  }

  /** The ring, drawn again only where what it shows has changed. */
  #draw() {
    const ring = this.#ring;
    if (!ring) {
      return;
    }
    const reading = this.#reading;
    const key = reading
      ? `value|${reading.mark}|${reading.value ?? ''}`
      : `segments|${this.#segments.map((s) => `${s.state}:${s.fraction.toFixed(3)}`).join(',')}`;
    if (key === this.#drawn) {
      return;
    }
    this.#drawn = key;
    const value = reading?.value ?? null;
    this.#state('value', reading !== null);
    this.#state('up', reading !== null && value !== null && value >= reading.mark);
    this.#state('down', reading !== null && value !== null && value < reading.mark);
    ring.replaceChildren(...(reading ? this.#valueParts(reading) : this.#segmentParts()));
  }

  #segmentParts() {
    const count = this.#segments.length;
    const each = 360 / count;
    return this.#segments.map((segment, index) => {
      // One segment is the whole ring, short of meeting itself.
      const from = count === 1 ? 0 : index * each + GAP / 2;
      const to = count === 1 ? 359.9 : (index + 1) * each - GAP / 2;
      const group = drawn('g', 'segment', { 'data-state': segment.state });
      // The arc is pointed at the color a page gives its state.
      group.style.setProperty(
        '--segment-gauge-segment',
        `var(--segment-gauge-${CSS.escape(segment.state)})`,
      );
      group.append(drawn('path', 'track', { d: arcPath(from, to) }));
      const fraction = Math.min(1, Math.max(0, segment.fraction));
      if (fraction > 0) {
        group.append(drawn('path', 'fill', { d: arcPath(from, from + (to - from) * fraction) }));
      }
      return group;
    });
  }

  /** @param {GaugeReading} reading */
  #valueParts(reading) {
    const mark = degreesOf(reading.mark);
    const parts = [drawn('circle', 'track', { cx: '50', cy: '50', r: String(RADIUS) })];
    if (reading.value !== null) {
      const value = degreesOf(reading.value);
      if (value !== mark) {
        parts.push(
          drawn('path', 'fill', { d: arcPath(Math.min(mark, value), Math.max(mark, value)) }),
        );
      }
    }
    const [x1, y1] = pointAt(mark, RADIUS - 8);
    const [x2, y2] = pointAt(mark, RADIUS + 8);
    parts.push(
      drawn('line', 'mark', {
        x1: x1.toFixed(2),
        y1: y1.toFixed(2),
        x2: x2.toFixed(2),
        y2: y2.toFixed(2),
      }),
    );
    if (reading.value !== null) {
      const [cx, cy] = pointAt(degreesOf(reading.value));
      parts.push(drawn('circle', 'knob', { cx: cx.toFixed(2), cy: cy.toFixed(2), r: '6' }));
    }
    return parts;
  }
}
