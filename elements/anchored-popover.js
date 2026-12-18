/**
 * A popover that opens from the control it belongs to, beside it, with an arrow
 * pointing at it, at every width, as a popover on iPad does. `<anchored-popover>`
 * is a popover (`popover="auto"` unless the page gives it another) with the role
 * of a dialog (`role="dialog"` unless the page gives it another): the Popover API
 * opens and closes it, and a tap outside or Escape puts it away. CSS anchor
 * positioning places it on the side of the control that `side` names, `top`, or
 * `bottom` where it names none, centered on the control and kept a margin inside
 * the window, in the room the window leaves on that side.
 *
 * Its `anchor` is the control that opens it: the element makes it the popover's
 * invoker, which the browser takes as the popover's anchor, and gives it
 * `aria-haspopup`, `aria-controls` and an `aria-expanded` that follows the
 * popover. Opened from JavaScript, by `showPopover()` or `togglePopover()`, the
 * popover takes the control as its source unless one is given, so it is placed
 * by the control however it opens. While the control is scrolled out of view
 * inside a box of its own, the browser hides the popover. Opening it moves the focus to its descendant marked
 * `autofocus` or `data-autofocus`, which unlike `autofocus` the page does not act
 * on as it loads, or else to the popover; closing it while the focus is inside or
 * nowhere gives the focus back to the control. Its one child is its body, which
 * scrolls where the room is too short for it, and its arrow is drawn on the edge
 * that faces the control, at the control's middle.
 *
 * Once it has opened it is in the state `below` or `above`, by the side of the
 * control the window left it room on, and in the state `held`: it keeps that
 * side while the page scrolls, the browser moves it with its control, and the
 * element does nothing. The element looks again at where the popover stands,
 * and where its arrow does, only when it opens, when the window or the popover
 * changes size, and when a scroll has pushed it out of the window: it then lets
 * the browser lay the popover out afresh, in the room there now is, and holds
 * it where it is found.
 */
export class AnchoredPopover extends HTMLElement {
  /** How near either end of the popover's edge its arrow may stand, in pixels. */
  static clearance = 20;

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'anchored-popover') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  /** How many popovers have been given an id, so each takes one of its own. */
  static #named = 0;

  #internals = this.attachInternals();
  /** @type {HTMLElement | null} */
  #anchor = null;
  /** @type {number | null} */
  #frame = null;
  /** @type {AbortController | null} */
  #controller = null;
  /** The popover's size when it was last placed, as its width and height. */
  #size = '';
  /** Tells of the popover changing size, as what it holds does. */
  #resized = new ResizeObserver(() => {
    if (`${this.offsetWidth} ${this.offsetHeight}` !== this.#size) {
      this.#schedule();
    }
  });
  /** Tells of the popover being pushed out of the window, as a scroll may. */
  #clipped = new IntersectionObserver(
    (entries) => {
      const latest = entries.at(-1);
      if (!latest) {
        return;
      }
      const { boundingClientRect: box, intersectionRect: seen } = latest;
      if (box.width - seen.width > 1 || box.height - seen.height > 1) {
        this.#schedule();
      }
    },
    { threshold: 1 },
  );

  /** The control that opens the popover, or null where none is set. */
  get anchor() {
    return this.#anchor;
  }

  set anchor(control) {
    const before = this.#anchor;
    if (before && before !== control) {
      before.removeAttribute('aria-controls');
      before.removeAttribute('aria-expanded');
      if (before instanceof HTMLButtonElement) {
        before.popoverTargetElement = null;
      }
    }
    this.#anchor = control;
    this.#connect();
    this.#schedule();
  }

  connectedCallback() {
    if (!this.id) {
      AnchoredPopover.#named += 1;
      this.id = `anchored-popover-${AnchoredPopover.#named}`;
    }
    if (!this.hasAttribute('popover')) {
      this.setAttribute('popover', 'auto');
    }
    if (!this.hasAttribute('role')) {
      this.setAttribute('role', 'dialog');
    }
    if (!this.hasAttribute('tabindex')) {
      this.tabIndex = -1;
    }
    this.#connect();
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.addEventListener('toggle', this, { signal });
    this.#watch(this.matches(':popover-open'));
  }

  disconnectedCallback() {
    this.#controller?.abort();
    this.#controller = null;
    this.#watch(false);
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
    }
    this.#frame = null;
  }

  /** @param {Event} event */
  handleEvent(event) {
    if (event.type === 'toggle') {
      this.#toggled();
    } else {
      this.#schedule();
    }
  }

  /**
   * Show the popover, from its control unless a source is given.
   *
   * @param {ShowPopoverOptions} [options]
   */
  showPopover(options) {
    super.showPopover(this.#from(options));
  }

  /**
   * Show the popover where it is hidden and hide it where it shows, from its
   * control unless a source is given.
   *
   * @param {TogglePopoverOptions | boolean} [options]
   * @returns {boolean}
   */
  togglePopover(options) {
    return super.togglePopover(
      this.#from(typeof options === 'boolean' ? { force: options } : options),
    );
  }

  /**
   * The options a popover is shown with, its control their source unless they name one.
   *
   * @template {ShowPopoverOptions} Options
   * @param {Options} [options]
   * @returns {Options | ShowPopoverOptions}
   */
  #from(options) {
    if (options?.source || !this.#anchor) {
      return options ?? {};
    }
    return { ...options, source: this.#anchor };
  }

  /** The control made the popover's invoker, saying what it opens. */
  #connect() {
    const control = this.#anchor;
    if (!control || !this.isConnected) {
      return;
    }
    control.setAttribute('aria-controls', this.id);
    if (!control.hasAttribute('aria-haspopup')) {
      control.setAttribute('aria-haspopup', 'dialog');
    }
    control.setAttribute('aria-expanded', String(this.matches(':popover-open')));
    if (control instanceof HTMLButtonElement) {
      control.popoverTargetElement = this;
    }
  }

  #toggled() {
    // A toggle event arrives after the fact: a close queued before a reopen must
    // not take the focus the reopen moved in, so the state read is the one now.
    const open = this.matches(':popover-open');
    this.#anchor?.setAttribute('aria-expanded', String(open));
    this.#watch(open);
    if (open) {
      const first = this.querySelector('[autofocus], [data-autofocus]');
      const focused = first instanceof HTMLElement ? first : this;
      focused.focus({ preventScroll: true });
      this.#place();
      return;
    }
    const active = document.activeElement;
    if (!active || active === document.body || this.contains(active)) {
      this.#anchor?.focus({ preventScroll: true });
    }
  }

  /**
   * Watch the popover while it is open, for what may move it or its arrow, and
   * let go of the side it was held on once it has closed.
   *
   * @param {boolean} open
   */
  #watch(open) {
    this.#resized.disconnect();
    this.#clipped.disconnect();
    window.removeEventListener('resize', this);
    if (open) {
      this.#resized.observe(this);
      this.#clipped.observe(this);
      window.addEventListener('resize', this);
    } else {
      const { states } = this.#internals;
      states.delete('held');
      states.delete('below');
      states.delete('above');
      this.#size = '';
    }
  }

  /**
   * Place the popover again, once for all that asked: it is let go in the next
   * frame, so the browser lays it out in the room there now is, and placed in
   * the frame after, where that layout is found.
   */
  #schedule() {
    if (this.#frame !== null || !this.matches(':popover-open')) {
      return;
    }
    this.#frame = requestAnimationFrame(() => {
      this.#internals.states.delete('held');
      this.#frame = requestAnimationFrame(() => {
        this.#frame = null;
        this.#place();
      });
    });
  }

  /**
   * Hold the popover on the side the browser laid it out on, and stand its
   * arrow on the edge that faces the control, at the control's middle, never
   * nearer either end of that edge than its clearance.
   */
  #place() {
    const control = this.#anchor;
    if (!control || !this.matches(':popover-open')) {
      return;
    }
    // Where the popover and its control are seen now, however far the page has
    // scrolled since the popover was laid out. The scale it opens with leaves
    // its middle where it is, and its own width is its layout box's.
    const width = this.offsetWidth;
    const own = this.getBoundingClientRect();
    const target = control.getBoundingClientRect();
    const below = own.top + own.height / 2 >= target.top + target.height / 2;
    const { states } = this.#internals;
    states.delete(below ? 'above' : 'below');
    states.add(below ? 'below' : 'above');
    states.add('held');
    this.#size = `${width} ${this.offsetHeight}`;
    const middle = target.left + target.width / 2 - (own.left + own.width / 2 - width / 2);
    const clearance = AnchoredPopover.clearance;
    const x = Math.min(width - clearance, Math.max(clearance, middle));
    // Where the arrow stands from either side, so the stylesheet narrows the
    // corner it stands near.
    for (const [name, value] of /** @type {const} */ ([
      ['--anchored-popover-arrow-at', x],
      ['--anchored-popover-arrow-from-right', width - x],
    ])) {
      const length = `${value.toFixed(1)}px`;
      if (this.style.getPropertyValue(name) !== length) {
        this.style.setProperty(name, length);
      }
    }
  }
}
