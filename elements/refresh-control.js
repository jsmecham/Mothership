/**
 * How firmly content resists being pulled past its top, as a share of the
 * scroller's height: the rubber band of a native scroll view, fitted.
 */
const RESISTANCE = 0.55;

/** The spokes of the activity indicator, revealed one by one as content is pulled. */
const SPOKES = 8;

/**
 * A control that refreshes the content it heads. `<refresh-control>` is the
 * first child of that content. Pulled down from the top of its scroller, the
 * content follows the finger with growing resistance, and the control's
 * activity indicator appears beneath it a spoke at a time. Pulled far enough,
 * still under the finger, the indicator turns and the control sends `refresh`;
 * let go, the content rests below it until the refresh is done, and then
 * returns. A page passes the work of a refresh to the event's
 * `detail.waitUntil()`, as a promise, and the control is in the state
 * `refreshing` until every promise it was given has settled. `refresh()` does
 * the same without a pull, for a button or a key. The element's own children,
 * such as when the content was last brought up to date, are shown beneath its
 * indicator.
 */
export class RefreshControl extends HTMLElement {
  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'refresh-control') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  #internals = this.attachInternals();
  /** The content the control heads, which a pull moves. */
  /** @type {HTMLElement | null} */
  #content = null;
  /** How far the content stands below its place, in pixels. */
  #pull = 0;
  /** The refresh under way, if there is one. */
  /** @type {Promise<void> | null} */
  #work = null;
  /** Whether a finger holds the content. */
  #holding = false;
  /**
   * The touch that may pull the content, from where it landed.
   *
   * @type {{ startY: number, from: number, height: number, scroller: Element } | null}
   */
  #gesture = null;
  /** @type {Animation[]} */
  #motion = [];

  constructor() {
    super();
    this.#internals.role = 'progressbar';
    this.#internals.ariaHidden = 'true';
  }

  connectedCallback() {
    const content = this.parentElement;
    this.#content = content;
    // Safari decides whether a touch's moves can be prevented by the listeners
    // in place when it lands, so the one that may prevent them is there from
    // the start, and does nothing unless a pull is under way.
    content?.addEventListener('touchstart', this, { passive: true });
    content?.addEventListener('touchmove', this, { passive: false });
    content?.addEventListener('touchend', this);
    content?.addEventListener('touchcancel', this);
  }

  disconnectedCallback() {
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      this.#content?.removeEventListener(type, this);
    }
    this.#stop();
    this.#place(0);
    this.#content = null;
  }

  /** Whether a refresh is under way. */
  get refreshing() {
    return this.#work !== null;
  }

  /**
   * Refresh as a pull would, and settle when the refresh is done. A refresh
   * already under way is joined rather than started again.
   *
   * @returns {Promise<void>}
   */
  refresh() {
    if (this.#work) {
      return this.#work;
    }
    const work = this.#begin();
    void this.#settle();
    return work;
  }

  /** @param {Event} event */
  handleEvent(event) {
    if (!(event instanceof TouchEvent)) {
      return;
    }
    if (event.type === 'touchstart') {
      this.#track(event);
    } else if (event.type === 'touchmove') {
      this.#follow(event);
    } else {
      this.#release();
    }
  }

  /** The height the control takes when the content rests below it. */
  get #height() {
    return this.offsetHeight;
  }

  /** How far the content is pulled before it refreshes: twice the control's height, fitted. */
  get #threshold() {
    return this.#height * 2;
  }

  /** The element that scrolls the content: the nearest that scrolls, or the page. */
  get #scroller() {
    for (let node = this.parentElement; node; node = node.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(node).overflowY)) {
        return node;
      }
    }
    return this.ownerDocument.scrollingElement ?? this.ownerDocument.documentElement;
  }

  /**
   * Note where a finger lands on content at its scroller's top, so that its
   * moves can pull the content. A touch elsewhere is left to scroll.
   *
   * @param {TouchEvent} start
   */
  #track(start) {
    this.#gesture = null;
    const scroller = this.#scroller;
    if (start.touches.length !== 1 || scroller.scrollTop > 0 || this.#motion.length) {
      return;
    }
    const height =
      scroller === this.ownerDocument.scrollingElement ? innerHeight : scroller.clientHeight;
    this.#gesture = { startY: start.touches[0].clientY, from: this.#pull, height, scroller };
  }

  /**
   * Follow a finger that pulls the content down. One that moves up first, or
   * that the browser has begun to scroll, is left to scroll.
   *
   * @param {TouchEvent} move
   */
  #follow(move) {
    const gesture = this.#gesture;
    if (!gesture) {
      return;
    }
    const distance = move.touches[0].clientY - gesture.startY;
    if (!this.#holding) {
      if (distance <= 0 || gesture.scroller.scrollTop > 0 || !move.cancelable) {
        this.#gesture = null;
        return;
      }
      this.#holding = true;
    }
    move.preventDefault();

    // The further the content is pulled, the less it follows: the rubber
    // band of a native scroll view.
    const pulled = Math.max(0, distance);
    const band = (1 - 1 / ((pulled * RESISTANCE) / gesture.height + 1)) * gesture.height;
    this.#place(gesture.from + band);
    if (!this.#work && this.#pull >= this.#threshold) {
      void this.#begin();
    }
  }

  /** Let go of the content, which settles where it rests. */
  #release() {
    this.#gesture = null;
    if (this.#holding) {
      this.#holding = false;
      void this.#settle();
    }
  }

  /**
   * Start a refresh: turn the indicator and ask the page for its work.
   *
   * @returns {Promise<void>}
   */
  #begin() {
    this.#internals.states.add('refreshing');
    this.#internals.ariaHidden = 'false';

    /** @type {Promise<unknown>[]} */
    const promises = [];
    const waitUntil = (/** @type {unknown} */ promise) => {
      promises.push(Promise.resolve(promise));
    };
    this.dispatchEvent(new CustomEvent('refresh', { bubbles: true, detail: { waitUntil } }));

    const work = Promise.allSettled(promises).then(() => this.#finish());
    this.#work = work;
    return work;
  }

  /** End a refresh, and let the content return to its place unless a finger holds it. */
  async #finish() {
    this.#work = null;
    this.#internals.states.delete('refreshing');
    this.#internals.ariaHidden = 'true';
    await this.#motionDone();
    if (!this.#holding) {
      await this.#settle();
    }
  }

  /**
   * Move the content from wherever it stands to where it rests: below the
   * control while it refreshes, and in its place otherwise. Content scrolled
   * past the control's height returns to its place at once, and the scroll
   * takes up the difference, so nothing on screen moves.
   */
  async #settle() {
    const to = this.#work ? this.#height : 0;
    const scroller = this.#scroller;
    if (to === 0 && this.#pull > 0 && scroller.scrollTop >= this.#pull) {
      const pull = this.#pull;
      this.#place(0);
      scroller.scrollTop -= pull;
      return;
    }

    await this.#animate(to);
  }

  /**
   * Animate the content to a distance below its place, with the system's
   * smooth spring, or at once under reduced motion.
   *
   * @param {number} to
   */
  async #animate(to) {
    const content = this.#content;
    if (!content || to === this.#pull) {
      // A move already headed there is let finish.
      await this.#motionDone();
      this.#place(to);
      return;
    }

    const style = getComputedStyle(this);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timing = {
      duration: still
        ? 0
        : Number.parseFloat(style.getPropertyValue('--spring-smooth-duration')) || 0,
      easing: style.getPropertyValue('--spring-smooth').trim() || 'ease-out',
    };

    const from = this.#pull;
    this.#pull = to;
    this.#internals.states.add('pulled');
    this.#motion = [
      content.animate({ translate: [`0 ${from}px`, `0 ${to}px`] }, timing),
      this.animate(
        {
          translate: [this.#pin(from), this.#pin(to)],
          '--refresh-control-spokes': [this.#spokes(from), this.#spokes(to)],
        },
        timing,
      ),
    ];
    await this.#motionDone();
    this.#motion = [];
    this.#place(this.#pull);
  }

  /** Wait for the motion under way, if any, to finish. */
  async #motionDone() {
    await Promise.allSettled(this.#motion.map((animation) => animation.finished));
  }

  #stop() {
    for (const animation of this.#motion) {
      animation.cancel();
    }
    this.#motion = [];
  }

  /**
   * How many spokes a pull reveals, all of them at the distance that refreshes.
   *
   * @param {number} pull
   */
  #spokes(pull) {
    return String(Math.min(SPOKES, Math.floor((pull / this.#threshold) * SPOKES)));
  }

  /**
   * Where the control stands, so that it keeps to the top of the gap a pull opens.
   *
   * @param {number} pull
   */
  #pin(pull) {
    return `0 ${-Math.max(0, pull - this.#height)}px`;
  }

  /**
   * Stand the content a distance below its place. The control keeps to the
   * gap above it, and once the gap is taller than the control it stays at the
   * gap's top, as the system's does.
   *
   * @param {number} pull
   */
  #place(pull) {
    this.#pull = pull;
    const content = this.#content;
    if (pull > 0) {
      this.#internals.states.add('pulled');
      content?.style.setProperty('translate', `0 ${pull}px`);
      this.style.setProperty('translate', this.#pin(pull));
      this.style.setProperty('--refresh-control-spokes', this.#spokes(pull));
    } else {
      this.#internals.states.delete('pulled');
      content?.style.removeProperty('translate');
      this.style.removeProperty('translate');
      this.style.removeProperty('--refresh-control-spokes');
    }
  }
}
