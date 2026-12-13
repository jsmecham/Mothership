// The scroller a chart's picture sits in while a person may move its view: a
// box the browser scrolls sideways, with the picture held still inside it and
// nothing else to see. The browser carries the gesture, a finger's swipe and
// what follows it, a wheel, a trackpad and the scroll bar, and the chart draws
// the picture again for where the scroller is. The scroller is as wide as the
// picture and as much longer inside as the view has room to move, and its
// position is counted from its left, whichever way the page's text runs.

/**
 * @typedef {object} ScrollerEvents
 * @property {() => void} scrolled A person moved the scroller.
 * @property {() => void} settled What a person moved has come to rest.
 */

export class Scroller {
  /** @type {SVGSVGElement} */
  #picture;
  /** @type {ScrollerEvents} */
  #events;
  #element = document.createElement('div');
  /** Where the chart last put the scroller, as the browser read it back; not a number once heard of. */
  #written = Number.NaN;
  #moving = false;
  #travel = 0;

  /**
   * @param {SVGSVGElement} picture
   * @param {ScrollerEvents} events
   */
  constructor(picture, events) {
    this.#picture = picture;
    this.#events = events;
    this.#element.className = 'chart-scroller';
    this.#element.addEventListener('scroll', () => this.#scroll());
    this.#element.addEventListener('scrollend', () => this.#settle());
  }

  /** Whether a person is moving the scroller, or what they moved has yet to come to rest. */
  get moving() {
    return this.#moving;
  }

  /** How far the scroller can be from its left, in CSS pixels. */
  get length() {
    return this.#element.scrollWidth - this.#element.clientWidth;
  }

  /** How far the scroller is from its left, in CSS pixels. */
  get offset() {
    const at = this.#element.scrollLeft;
    return this.#leftward ? at + this.length : at;
  }

  /** Whether the scroller counts from its right: the page's text runs right to left. */
  get #leftward() {
    return getComputedStyle(this.#element).direction === 'rtl';
  }

  /**
   * Puts the picture inside the scroller, where the picture was; a picture
   * that had the focus keeps it.
   */
  attach() {
    if (this.#picture.parentElement === this.#element) {
      return;
    }
    const focused = this.#picture.matches(':focus');
    this.#picture.before(this.#element);
    this.#element.append(this.#picture);
    if (focused) {
      this.#picture.focus({ preventScroll: true });
    }
  }

  /** Puts the picture back where the scroller is, and takes the scroller away. */
  detach() {
    if (this.#picture.parentElement !== this.#element) {
      return;
    }
    const focused = this.#picture.matches(':focus');
    this.#element.replaceWith(this.#picture);
    this.rest();
    if (focused) {
      this.#picture.focus({ preventScroll: true });
    }
  }

  /**
   * Forgets a move under way: a scroller taken out of the document is at its
   * start once it is back, and comes to rest nowhere.
   */
  rest() {
    this.#moving = false;
    this.#written = Number.NaN;
  }

  /**
   * Makes the scroller `length` pixels longer inside than it is wide.
   *
   * @param {number} length
   */
  lengthen(length) {
    const travel = Math.max(0, Math.round(length));
    if (travel !== this.#travel) {
      this.#travel = travel;
      this.#element.style.setProperty('--chart-travel', `${travel}px`);
    }
  }

  /**
   * Puts the scroller `offset` pixels from its left, or as near as it reaches,
   * unless it is there already. The move is the chart's own, and is not told
   * as a person's.
   *
   * @param {number} offset
   */
  scrollTo(offset) {
    const length = this.length;
    /** @param {number} at */
    const within = (at) => Math.min(length, Math.max(0, at));
    const target = within(offset);
    // A scroller drawn beyond an end, as it springs back to it, is at that end.
    if (Math.abs(within(this.offset) - target) < 0.5) {
      return;
    }
    this.#element.scrollLeft = this.#leftward ? target - length : target;
    this.#written = this.#element.scrollLeft;
  }

  #scroll() {
    const own = Math.abs(this.#element.scrollLeft - this.#written) < 1;
    this.#written = Number.NaN;
    if (own) {
      return;
    }
    this.#moving = true;
    this.#events.scrolled();
  }

  #settle() {
    if (!this.#moving) {
      return;
    }
    this.#moving = false;
    this.#events.settled();
  }
}
