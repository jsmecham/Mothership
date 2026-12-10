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
 * invoker and gives it `aria-haspopup`, `aria-controls` and an `aria-expanded`
 * that follows the popover. Opening it moves the focus to its descendant marked
 * `autofocus` or `data-autofocus`, which unlike `autofocus` the page does not act
 * on as it loads, or else to the popover; closing it while the focus is inside or
 * nowhere gives the focus back to the control. Its one child is its body, which
 * scrolls where the room is too short for it, and its arrow is drawn on the edge
 * that faces the control, at the control's middle, in the state `below` when the
 * popover opens beneath it.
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

  /** How many popovers have been named, so each takes a name of its own. */
  static #named = 0;

  #internals = this.attachInternals();
  /** @type {HTMLElement | null} */
  #anchor = null;
  #name = '';
  /** @type {number | null} */
  #frame = null;
  /** @type {AbortController | null} */
  #controller = null;
  /** Whether the element gave the control its `aria-haspopup`, rather than the page. */
  #gavePopup = false;

  /** The control that opens the popover, or null where none is set. */
  get anchor() {
    return this.#anchor;
  }

  set anchor(control) {
    if (this.#anchor !== control) {
      this.#release();
    }
    this.#anchor = control;
    this.#connect();
  }

  connectedCallback() {
    // A property a page set before the element was defined hides its setter.
    for (const name of ['anchor']) {
      if (Object.hasOwn(this, name)) {
        const value = Reflect.get(this, name);
        Reflect.deleteProperty(this, name);
        Reflect.set(this, name, value);
      }
    }
    if (!this.#name) {
      AnchoredPopover.#named += 1;
      this.#name = `--anchored-popover-${AnchoredPopover.#named}`;
      if (!this.id) {
        this.id = `anchored-popover-${AnchoredPopover.#named}`;
      }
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
    this.style.setProperty('position-anchor', this.#name);
    this.#connect();
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.addEventListener('toggle', this, { signal });
    window.addEventListener('resize', this, { signal });
    window.addEventListener('scroll', this, { signal, capture: true, passive: true });
  }

  disconnectedCallback() {
    this.#controller?.abort();
    this.#controller = null;
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
    }
    this.#frame = null;
    this.#release();
  }

  /** @param {Event} event */
  handleEvent(event) {
    if (event.type === 'toggle') {
      this.#toggled();
    } else {
      this.#schedule();
    }
  }

  /** The control named as the popover's anchor and invoker, saying what it opens. */
  #connect() {
    const control = this.#anchor;
    if (!control || !this.isConnected) {
      return;
    }
    control.style.setProperty('anchor-name', this.#name);
    control.setAttribute('aria-controls', this.id);
    if (!control.hasAttribute('aria-haspopup')) {
      control.setAttribute('aria-haspopup', 'dialog');
      this.#gavePopup = true;
    }
    control.setAttribute('aria-expanded', String(this.matches(':popover-open')));
    if (control instanceof HTMLButtonElement) {
      control.popoverTargetElement = this;
    }
  }

  /** Take back from the control what the element gave it, while it is not the popover's. */
  #release() {
    const control = this.#anchor;
    if (!control) {
      return;
    }
    control.style.removeProperty('anchor-name');
    control.removeAttribute('aria-controls');
    control.removeAttribute('aria-expanded');
    if (this.#gavePopup) {
      control.removeAttribute('aria-haspopup');
      this.#gavePopup = false;
    }
    if (control instanceof HTMLButtonElement) {
      control.popoverTargetElement = null;
    }
  }

  #toggled() {
    // A toggle event arrives after the fact: a close queued before a reopen must
    // not take the focus the reopen moved in, so the state read is the one now.
    const open = this.matches(':popover-open');
    this.#anchor?.setAttribute('aria-expanded', String(open));
    if (open) {
      const first = this.querySelector('[autofocus], [data-autofocus]');
      const focused = first instanceof HTMLElement ? first : this;
      focused.focus({ preventScroll: true });
      this.#schedule();
      return;
    }
    const active = document.activeElement;
    if (!active || active === document.body || this.contains(active)) {
      this.#anchor?.focus({ preventScroll: true });
    }
  }

  #schedule() {
    if (this.#frame !== null || !this.matches(':popover-open')) {
      return;
    }
    this.#frame = requestAnimationFrame(() => {
      this.#frame = null;
      this.#place();
    });
  }

  /**
   * The arrow on the edge that faces the control, at the control's middle, never
   * nearer either end of that edge than its clearance.
   */
  #place() {
    const control = this.#anchor;
    if (!control || !this.matches(':popover-open')) {
      return;
    }
    // The popover's own layout box, which the scale it opens with does not move.
    const left = this.offsetLeft;
    const width = this.offsetWidth;
    const target = control.getBoundingClientRect();
    if (this.offsetTop >= target.top + target.height / 2) {
      this.#internals.states.add('below');
    } else {
      this.#internals.states.delete('below');
    }
    const middle = target.left + target.width / 2 - left;
    const clearance = AnchoredPopover.clearance;
    const at = Math.min(width - clearance, Math.max(clearance, middle));
    this.style.setProperty('--anchored-popover-arrow-at', `${at.toFixed(1)}px`);
  }
}
