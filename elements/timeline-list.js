/**
 * @typedef {'neutral' | 'positive' | 'caution' | 'destructive' | 'pending'} TimelineTone
 * The tones with a color of their own; `pending` is an entry still to come. A
 * page with tones of its own names them in their place, as the `Tone` each of
 * these types takes.
 */

/**
 * @template {string} [Tone=TimelineTone]
 * @typedef {object} TimelineEntry One entry of a timeline.
 * @property {string} key Unique within the timeline; an entry keeps its row
 *   while its key stays.
 * @property {string} time When it happened, in the page's words.
 * @property {string} text What happened.
 * @property {Tone} tone What its dot is colored by, carried as the row's
 *   `data-tone`: the dot's color is the property `--timeline-list-<tone>`.
 */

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
 * A list of what happened, in order. `<timeline-list>` draws its `entries` as an
 * ordered list of grouped rows, each its time, a dot in its entry's tone and its
 * words, the tone carried as the row's `data-tone`; an entry still to come is
 * quiet. A dot's color is the property `--timeline-list-<tone>`, which a page
 * gives a tone of its own. A row is kept by its entry's key, so an entry that
 * stays keeps its row as others come and go. Its `label` names the list.
 *
 * @template {string} [Tone=TimelineTone]
 */
export class TimelineList extends HTMLElement {
  static observedAttributes = ['label'];

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'timeline-list') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  /** @type {ReadonlyArray<TimelineEntry<Tone>>} */
  #entries = [];
  /** @type {HTMLOListElement | null} */
  #list = null;

  /** The entries, in the order they are drawn. */
  get entries() {
    return this.#entries;
  }

  set entries(entries) {
    this.#entries = entries;
    this.#render();
  }

  connectedCallback() {
    if (!this.#list) {
      this.#list = document.createElement('ol');
      this.#list.className = 'list';
      this.replaceChildren(this.#list);
    }
    this.#label();
    this.#render();
  }

  attributeChangedCallback() {
    this.#label();
  }

  #label() {
    const label = this.getAttribute('label');
    if (!this.#list) {
      return;
    }
    if (label === null) {
      this.#list.removeAttribute('aria-label');
    } else {
      this.#list.setAttribute('aria-label', label);
    }
  }

  /** A row for each entry, in the entries' order, a row kept for each key that stays. */
  #render() {
    const list = this.#list;
    if (!list) {
      return;
    }
    /** @type {Map<string, HTMLLIElement>} */
    const kept = new Map();
    for (const row of list.children) {
      const key = row instanceof HTMLLIElement ? row.dataset.key : undefined;
      if (row instanceof HTMLLIElement && key !== undefined) {
        kept.set(key, row);
      }
    }
    const rows = this.#entries.map((entry) => {
      const row = kept.get(entry.key) ?? TimelineList.#row(entry.key);
      kept.delete(entry.key);
      if (row.dataset.tone !== entry.tone) {
        row.dataset.tone = entry.tone;
        // The row is pointed at the color a page gives its tone.
        row.style.setProperty(
          '--timeline-list-tone',
          `var(--timeline-list-${CSS.escape(entry.tone)})`,
        );
      }
      const [time, , text] = row.children;
      textOf(time, entry.time);
      textOf(text, entry.text);
      return row;
    });
    for (const row of kept.values()) {
      row.remove();
    }
    rows.forEach((row, index) => {
      if (list.children[index] !== row) {
        list.insertBefore(row, list.children[index] ?? null);
      }
    });
  }

  /** @param {string} key */
  static #row(key) {
    const row = document.createElement('li');
    row.dataset.key = key;
    const time = document.createElement('span');
    time.className = 'timeline-list-time';
    const dot = document.createElement('span');
    dot.className = 'timeline-list-dot';
    dot.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'timeline-list-text';
    row.append(time, dot, text);
    return row;
  }
}
