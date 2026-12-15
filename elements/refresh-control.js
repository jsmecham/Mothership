// What the system's own control does, measured at each frame of pulls on it in
// the iOS 26.5 simulator, in scrollers 334 to 874 points tall.

/** The finger's first travel, which a scroll view lets go by. */
const SLACK = 10;

/**
 * How freely content follows a finger once the control is uncovered: the
 * rubber band of a scroll view, against the scroller's height.
 */
const RESISTANCE = 0.55;

/** How far content is pulled to refresh, as a share of its scroller's height, and at least. */
const REACH = 0.198;
const LEAST_REACH = 73;

/** Content let go falls by a factor of e every tenth of a second. */
const RELEASE = {
  duration: 700,
  easing: `linear(${Array.from({ length: 29 }, (_, step) =>
    ((1 - Math.exp(-step / 4)) / (1 - Math.exp(-7))).toFixed(3),
  ).join()})`,
};

/** Content closes the gap when a refresh is done. */
const ENDING = { duration: 300, easing: 'ease-in-out' };

/** How far from its top a scroller may stand and still be pulled: a fraction left by a bounce. */
const NEAR_TOP = 1.5;

/** How far a finger may stray up or across before it is taken to scroll. */
const STRAY = 4;

/** The spokes of the activity indicator, revealed one by one as content is pulled. */
const SPOKES = 8;

/**
 * A control that refreshes the content it heads. `<refresh-control>` is the
 * first child of that content. Pulled down from the top of its scroller, the
 * content follows the finger until the control is uncovered and resists it from
 * there, and the control's activity indicator appears a spoke at a time. Pulled far enough,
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
  /** Whether a finger is on the content, and whether its pull has had its refresh. */
  #touched = false;
  #spent = false;
  /**
   * The touch that may pull the content, from where it landed.
   *
   * @type {{ startX: number, startY: number, from: number, scroller: Element } | null}
   */
  #gesture = null;
  /** The scroller watched for a bounce of the browser's own, and how far it has bounced. */
  /** @type {Element | null} */
  #watched = null;
  #bounce = 0;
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
    this.#watch(null);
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
    if (event.type === 'scroll') {
      this.#ride();
    }
    if (!('TouchEvent' in globalThis) || !(event instanceof TouchEvent)) {
      return;
    }
    if (event.type === 'touchstart') {
      this.#track(event);
    } else if (event.type === 'touchmove') {
      this.#follow(event);
    } else if (event.touches.length === 0) {
      this.#release();
    }
  }

  /** The height the control takes when the content rests below it. */
  get #height() {
    return this.offsetHeight;
  }

  /** How far the content is pulled before it refreshes, the control uncovered at the least. */
  get #threshold() {
    const scroller = this.#gesture?.scroller ?? this.#scroller;
    return Math.max(LEAST_REACH, this.#height, REACH * this.#extent(scroller));
  }

  /**
   * How tall a scroller shows, which for the page is the window.
   *
   * @param {Element} scroller
   */
  #extent(scroller) {
    return scroller === this.ownerDocument.scrollingElement ? innerHeight : scroller.clientHeight;
  }

  /** How far the content is seen to stand below its place, on its way somewhere or at rest. */
  get #standing() {
    const [, y = '0'] = this.#content ? getComputedStyle(this.#content).translate.split(' ') : [];
    return Number.parseFloat(y);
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
   * moves can pull the content. A touch elsewhere is left to scroll, though the
   * browser may bounce the content when it reaches the top.
   *
   * @param {TouchEvent} start
   */
  #track(start) {
    const scroller = this.#scroller;
    this.#gesture = null;
    this.#touched = true;
    this.#spent = this.#work !== null;
    this.#watch(this.#heads(scroller) ? scroller : null);
    if (start.touches.length !== 1 || scroller.scrollTop > NEAR_TOP) {
      return;
    }
    const [{ clientX: startX, clientY: startY }] = start.touches;
    this.#gesture = { startX, startY, from: this.#pull, scroller };
  }

  /**
   * Follow a finger that pulls the content down. One that moves up or across
   * first, or that the browser has begun to scroll, is left to scroll; one that
   * has barely moved may still do any of them. Content that is on its way
   * somewhere is caught where it stands.
   *
   * @param {TouchEvent} move
   */
  #follow(move) {
    const gesture = this.#gesture;
    if (!gesture) {
      return;
    }
    const [{ clientX, clientY }] = move.touches;
    const distance = clientY - gesture.startY;
    if (!this.#holding) {
      const across = Math.abs(clientX - gesture.startX);
      if (
        !move.cancelable ||
        distance < -STRAY ||
        (across > STRAY && across > Math.abs(distance))
      ) {
        this.#gesture = null;
        return;
      }
      if (distance <= 0) {
        return;
      }
      this.#holding = true;
      this.#catch();
      gesture.from = this.#pull;
    }
    move.preventDefault();

    this.#place(gesture.from + this.#given(distance, gesture));
    this.#reach(this.#pull);
  }

  /**
   * How far content moves for a finger's travel: not at all for the first of
   * it, then exactly as far until the control is uncovered, and less and less
   * from there.
   *
   * @param {number} distance
   * @param {{ from: number, scroller: Element }} gesture
   */
  #given(distance, { from, scroller }) {
    const travel = Math.max(0, distance - SLACK);
    const free = Math.max(0, this.#height - from);
    if (travel <= free) {
      return travel;
    }
    const extent = this.#extent(scroller);
    return free + (1 - 1 / (((travel - free) * RESISTANCE) / extent + 1)) * extent;
  }

  /**
   * Refresh once the finger has brought the content far enough: once for each
   * pull, and not for one that began during a refresh.
   *
   * @param {number} pull
   */
  #reach(pull) {
    if (!this.#spent && pull >= this.#threshold) {
      this.#spent = true;
      void this.#begin();
    }
  }

  /** Let go of the content, which settles where it rests. */
  #release() {
    this.#gesture = null;
    this.#touched = false;
    if (this.#holding || this.#bounce > 0) {
      this.#holding = false;
      void this.#settle();
    }
  }

  /**
   * Whether the content stands at the very top of what its scroller scrolls, so
   * that a bounce opens its gap where the control is.
   *
   * @param {Element} scroller
   */
  #heads(scroller) {
    const edge =
      scroller === this.ownerDocument.scrollingElement
        ? 0
        : scroller.getBoundingClientRect().top + scroller.clientTop;
    const top = this.#content?.getBoundingClientRect().top ?? 0;
    return top - this.#standing - edge + scroller.scrollTop < 1;
  }

  /**
   * Watch a scroller for a bounce of the browser's own, and no other.
   *
   * @param {Element | null} scroller
   */
  #watch(scroller) {
    if (scroller === this.#watched) {
      return;
    }
    // The page's own scrolling is told to its document.
    const source = (/** @type {Element | null} */ element) =>
      element === this.ownerDocument.scrollingElement ? this.ownerDocument : element;
    source(this.#watched)?.removeEventListener('scroll', this);
    source(scroller)?.addEventListener('scroll', this, { passive: true });
    this.#watched = scroller;
    this.#bounce = 0;
  }

  /**
   * Stand in the gap that opens when Safari has taken a touch and bounces the
   * content itself, and refresh if a finger opens it far enough.
   */
  #ride() {
    const before = this.#bounce;
    this.#bounce = Math.max(0, -(this.#watched?.scrollTop ?? 0));
    if (this.#bounce > 0) {
      const gap = this.#pull + this.#bounce;
      this.#show(gap);
      if (this.#touched) {
        this.#reach(gap);
      }
    } else if (before > 0 && !this.#motion.length) {
      this.#place(this.#pull);
    }
  }

  /**
   * Start a refresh: turn the indicator and ask the page for its work.
   *
   * @returns {Promise<void>}
   */
  #begin() {
    this.#internals.states.add('refreshing');
    this.#internals.states.add('turning');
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
   * Animate the content to a distance below its place as the system does, or at
   * once under reduced motion.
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

    const from = this.#pull;
    this.#pull = to;
    this.#internals.states.add('pulled');
    // An indicator that has turned keeps turning as it leaves, and fades.
    const leaving = to === 0 && this.#internals.states.has('turning');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timing = {
      ...(leaving && from <= this.#height ? ENDING : RELEASE),
      ...(still && { duration: 0 }),
    };
    const motion = [
      content.animate({ translate: [`0 ${from}px`, `0 ${to}px`] }, timing),
      this.animate(
        {
          translate: [this.#pin(from), this.#pin(to)],
          '--refresh-control-spokes': [this.#spokes(from), this.#spokes(to)],
          ...(leaving && { opacity: [1, 0] }),
        },
        timing,
      ),
    ];
    this.#motion = motion;
    await this.#motionDone();
    // A finger may have caught the content on its way.
    if (this.#motion === motion) {
      this.#motion = [];
      this.#place(to);
    }
  }

  /** Wait for the motion under way, if any, to finish. */
  async #motionDone() {
    await Promise.allSettled(this.#motion.map((animation) => animation.finished));
  }

  /** Stop the content where it stands on its way somewhere. */
  #catch() {
    if (this.#motion.length) {
      const pull = this.#standing;
      this.#stop();
      this.#place(pull);
    }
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
      content?.style.setProperty('translate', `0 ${pull}px`);
      this.#show(pull);
    } else {
      this.#internals.states.delete('pulled');
      if (!this.#work) {
        this.#internals.states.delete('turning');
      }
      content?.style.removeProperty('translate');
      this.style.removeProperty('translate');
      this.style.removeProperty('--refresh-control-spokes');
    }
  }
  /**
   * Show the control at the top of a gap, with the spokes the gap reveals.
   *
   * @param {number} gap
   */
  #show(gap) {
    this.#internals.states.add('pulled');
    this.style.setProperty('translate', this.#pin(gap));
    this.style.setProperty('--refresh-control-spokes', this.#spokes(gap));
  }
}
