/**
 * A button that copies. `<copy-button>` wraps a button of the page's own: a
 * press copies the text of the element its `for` attribute names, or its own
 * `value`, or the block of code it comes directly before, and for a moment
 * the element is in the state `copied`, which the stylesheet marks with a
 * check. The words of a child with `role="status"` are announced with
 * `ariaNotify()`, so the copy is read out in the page's own words; the child
 * itself stays hidden.
 */
export class CopyButton extends HTMLElement {
  /** How long the copy is acknowledged for, in milliseconds. */
  static acknowledged = 2000;

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'copy-button') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  #internals = this.attachInternals();
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer;

  connectedCallback() {
    this.addEventListener('click', this);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this);
    clearTimeout(this.#timer);
  }

  /**
   * The text a press copies: that of the element `for` names, or the `value`,
   * or the block of code the element comes directly before.
   */
  get text() {
    const named = this.getAttribute('for');
    const next = this.nextElementSibling;
    const source = named
      ? this.ownerDocument.getElementById(named)
      : !this.hasAttribute('value') && next instanceof HTMLPreElement
        ? next
        : null;
    return source ? (source.textContent ?? '') : (this.getAttribute('value') ?? '');
  }

  /** @param {Event} event */
  async handleEvent(event) {
    if (!(event.target instanceof Element) || !event.target.closest('button')) {
      return;
    }
    try {
      await navigator.clipboard.writeText(this.text);
    } catch {
      // A browser that will not copy leaves the button as it was.
      return;
    }
    this.#acknowledge(true);
    this.#announce();
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#acknowledge(false), CopyButton.acknowledged);
    this.dispatchEvent(new Event('copied', { bubbles: true }));
  }

  /** @param {boolean} copied */
  #acknowledge(copied) {
    if (copied) {
      this.#internals.states.add('copied');
    } else {
      this.#internals.states.delete('copied');
    }
  }

  /** Read out the words the page gave for a copy, found at the time, so a page may replace them. */
  #announce() {
    const words = this.querySelector(':scope > [role="status"]')?.textContent?.trim();
    if (words) {
      // `ariaNotify()` is not yet in the DOM's own types.
      /** @type {this & { ariaNotify(announcement: string): void }} */ (this).ariaNotify(words);
    }
  }
}
