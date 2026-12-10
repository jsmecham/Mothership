/**
 * @typedef {'none' | 'normal' | 'routine' | 'caution' | 'warning' | 'critical'} IntervalLevel
 * A cell's level: `normal` and `routine` are quiet, `caution`, `warning` and
 * `critical` call for a look, and `none` is an interval not recorded or not yet
 * known.
 */

/**
 * @typedef {object} IntervalCell One cell: an interval and how it went.
 * @property {number} from Where the interval starts.
 * @property {number} to Where it ends, not included.
 * @property {IntervalLevel} level
 * @property {string} label Its accessible name: the interval and what it says,
 *   in the page's words.
 */

/**
 * @typedef {object} IntervalAxis A label on an axis.
 * @property {string} label What names it to assistive technology.
 * @property {string} tick What is drawn, empty where nothing is, so an axis can
 *   be labelled sparsely and still be read whole.
 */

/**
 * @typedef {IntervalAxis & { cells: ReadonlyArray<IntervalCell> }} IntervalRow
 * One row: its label and its cells, one per column.
 */

/**
 * @typedef {object} IntervalPlace A cell's place, each counted from 0.
 * @property {number} row
 * @property {number} column
 */

/** @typedef {IntervalPlace & { cell: IntervalCell }} IntervalChoice What `choose` carries. */

/**
 * The keys that move the focus, by the rows and columns each steps in a grid
 * whose text runs left to right.
 *
 * @type {Readonly<Record<string, readonly [number, number]>>}
 */
const STEPS = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/**
 * Set an element's text, only where it changed.
 *
 * @param {Element} element
 * @param {string} value
 */
function textOf(element, value) {
  if (element.textContent !== value) {
    element.textContent = value;
  }
}

/**
 * Set or, with null, remove an attribute, only where it changed.
 *
 * @param {Element} element
 * @param {string} name
 * @param {string | null} value
 */
function attributeOf(element, name, value) {
  if (value === null) {
    element.removeAttribute(name);
  } else if (element.getAttribute(name) !== value) {
    element.setAttribute(name, value);
  }
}

/**
 * Fill a header cell with an axis label: the tick drawn, the label read. A row's
 * label drawn whole is the header's own text; a column's tick is always drawn
 * apart, so it takes no width from its column.
 *
 * @param {HTMLTableCellElement} header
 * @param {IntervalAxis} axis
 * @param {boolean} plain
 */
function axisOf(header, axis, plain) {
  if (plain && axis.tick === axis.label) {
    textOf(header, axis.label);
    return;
  }
  let [tick, label] = header.children;
  if (!tick || !label) {
    tick = document.createElement('span');
    tick.className = 'tick';
    tick.setAttribute('aria-hidden', 'true');
    label = document.createElement('span');
    label.className = 'visually-hidden';
    header.replaceChildren(tick, label);
  }
  textOf(tick, axis.tick);
  textOf(label, axis.label);
}

/**
 * A grid of intervals. `<interval-grid>` draws its `rows`, each a label and a row
 * of cells, one cell an interval with a level and its words, under an optional
 * row of column labels, as a table made a grid for assistive technology. It has
 * one tab stop; the arrow keys move from cell to cell, Home and End to a row's
 * ends and, with Control, to the grid's, and Enter, Space or a press chooses a
 * cell, which is shown as chosen and raises `choose`. It scrolls sideways within
 * itself with its row labels held in view, and opens at its end, where the
 * newest interval is. It holds no words of its own: its `label` names it.
 */
export class IntervalGrid extends HTMLElement {
  static observedAttributes = ['label'];

  /**
   * Register the element, unless its name is taken.
   *
   * @param {string} [name]
   */
  static define(name = 'interval-grid') {
    if (!customElements.get(name)) {
      customElements.define(name, this);
    }
  }

  /** @type {ReadonlyArray<IntervalRow>} */
  #rows = [];
  /** @type {ReadonlyArray<IntervalAxis>} */
  #columns = [];
  /** @type {IntervalPlace | null} */
  #chosen = null;
  /**
   * The cell that holds the grid's one tab stop.
   *
   * @type {IntervalPlace | null}
   */
  #focus = null;
  /**
   * Whether the person has moved the tab stop. Until they have, it is the chosen
   * cell or the newest, whatever shape the grid takes as its rows arrive.
   */
  #focusMoved = false;
  #table = document.createElement('table');
  #head = document.createElement('thead');
  #body = document.createElement('tbody');
  /** Whether the grid has opened at its end, which it does once it has a size and cells. */
  #opened = false;
  /** @type {ResizeObserver | null} */
  #resize = null;

  constructor() {
    super();
    this.#table.setAttribute('role', 'grid');
    this.#table.append(this.#head, this.#body);
  }

  connectedCallback() {
    // A property a page set before the element was defined hides its setter.
    for (const name of ['rows', 'columns', 'chosen']) {
      if (Object.hasOwn(this, name)) {
        const value = Reflect.get(this, name);
        Reflect.deleteProperty(this, name);
        Reflect.set(this, name, value);
      }
    }
    if (this.#table.parentNode !== this) {
      this.append(this.#table);
    }
    this.#table.addEventListener('keydown', this);
    this.#table.addEventListener('click', this);
    this.#table.addEventListener('focusin', this);
    this.#resize = new ResizeObserver(() => this.#open());
    this.#resize.observe(this);
    this.#render();
  }

  disconnectedCallback() {
    this.#table.removeEventListener('keydown', this);
    this.#table.removeEventListener('click', this);
    this.#table.removeEventListener('focusin', this);
    this.#resize?.disconnect();
    this.#resize = null;
  }

  attributeChangedCallback() {
    attributeOf(this.#table, 'aria-label', this.getAttribute('label'));
  }

  /** The rows, each with its label and one cell per column. */
  get rows() {
    return this.#rows;
  }

  set rows(rows) {
    this.#rows = rows;
    this.#render();
  }

  /** The columns' labels, drawn above the cells; none draws no row of them. */
  get columns() {
    return this.#columns;
  }

  set columns(columns) {
    this.#columns = columns;
    this.#render();
  }

  /** The cell shown as chosen, or null for none. */
  get chosen() {
    return this.#chosen;
  }

  set chosen(place) {
    this.#chosen = place;
    this.#render();
  }

  /** The number of columns: the most cells a row has. */
  get #width() {
    return Math.max(0, ...this.#rows.map((row) => row.cells.length));
  }

  /**
   * The cell at a place, or null.
   *
   * @param {IntervalPlace} place
   */
  #cellAt(place) {
    return this.#body.rows[place.row]?.cells[place.column + 1] ?? null;
  }

  /**
   * The place within the grid nearest to `place`.
   *
   * @param {IntervalPlace} place
   * @returns {IntervalPlace}
   */
  #clamp(place) {
    const lastRow = Math.max(0, this.#rows.length - 1);
    const row = Math.min(Math.max(place.row, 0), lastRow);
    const lastColumn = Math.max(0, (this.#rows[row]?.cells.length ?? 0) - 1);
    return { row, column: Math.min(Math.max(place.column, 0), lastColumn) };
  }

  /** The rows and columns, their cells reused where the grid keeps its shape. */
  #render() {
    const width = this.#width;
    const fromEnd = this.#endDistance();
    // The column labels, after a corner above the row labels.
    if (this.#columns.length === 0) {
      this.#head.replaceChildren();
    } else {
      let row = this.#head.rows[0];
      if (!row) {
        row = this.#head.insertRow();
        row.append(document.createElement('td'));
      }
      while (row.cells.length > this.#columns.length + 1) {
        row.lastElementChild?.remove();
      }
      while (row.cells.length < this.#columns.length + 1) {
        const header = document.createElement('th');
        header.scope = 'col';
        row.append(header);
      }
      this.#columns.forEach((axis, index) => {
        axisOf(row.cells[index + 1], axis, false);
      });
    }
    // The rows, each a header and its cells.
    while (this.#body.rows.length > this.#rows.length) {
      this.#body.lastElementChild?.remove();
    }
    while (this.#body.rows.length < this.#rows.length) {
      const header = document.createElement('th');
      header.scope = 'row';
      this.#body.insertRow().append(header);
    }
    this.#focus =
      this.#rows.length > 0 && width > 0
        ? this.#clamp(
            (this.#focusMoved ? this.#focus : null) ??
              this.#chosen ?? { row: 0, column: width - 1 },
          )
        : null;
    this.#rows.forEach((source, r) => {
      const row = this.#body.rows[r];
      axisOf(row.cells[0], source, true);
      while (row.cells.length > source.cells.length + 1) {
        row.lastElementChild?.remove();
      }
      while (row.cells.length < source.cells.length + 1) {
        row.append(document.createElement('td'));
      }
      source.cells.forEach((cell, c) => {
        const element = row.cells[c + 1];
        attributeOf(element, 'class', cell.level);
        attributeOf(element, 'aria-label', cell.label);
        const chosen = this.#chosen?.row === r && this.#chosen.column === c;
        attributeOf(element, 'aria-selected', String(chosen));
        const focusable = this.#focus?.row === r && this.#focus.column === c;
        attributeOf(element, 'tabindex', focusable ? '0' : '-1');
      });
    });
    // A grid at its end stays there as it grows, so the newest interval stays in view.
    if (fromEnd !== null && fromEnd <= 1) {
      this.#toEnd();
    }
    this.#open();
  }

  /** How far the grid is scrolled from its end, or null before it has a size. */
  #endDistance() {
    if (this.clientWidth === 0) {
      return null;
    }
    return this.scrollWidth - this.clientWidth - Math.abs(this.scrollLeft);
  }

  /** Scroll to the end, where the newest interval is, whichever way the text runs. */
  #toEnd() {
    const end = this.scrollWidth - this.clientWidth;
    this.scrollLeft = getComputedStyle(this).direction === 'rtl' ? -end : end;
  }

  /** Open the grid at its end the first time it has a size and cells. */
  #open() {
    if (this.#opened || this.clientWidth === 0 || this.#width === 0) {
      return;
    }
    this.#opened = true;
    this.#toEnd();
  }

  /**
   * Move the tab stop and the focus to a place, scrolled into view beside the
   * row labels.
   *
   * @param {IntervalPlace} place
   */
  #move(place) {
    const target = this.#clamp(place);
    const previous = this.#focus === null ? null : this.#cellAt(this.#focus);
    const cell = this.#cellAt(target);
    if (!cell) {
      return;
    }
    previous?.setAttribute('tabindex', '-1');
    cell.setAttribute('tabindex', '0');
    this.#focus = target;
    this.#focusMoved = true;
    cell.focus({ preventScroll: true });
    this.#reveal(cell);
  }

  /**
   * Scroll a cell into view, clear of the row labels held at the start.
   *
   * @param {HTMLTableCellElement} cell
   */
  #reveal(cell) {
    const header = cell.parentElement?.firstElementChild;
    const view = this.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    const rtl = getComputedStyle(this).direction === 'rtl';
    const held = header instanceof HTMLElement ? header.getBoundingClientRect().width : 0;
    const start = rtl ? view.right - held - box.right : box.left - (view.left + held);
    const end = rtl ? box.left - view.left : view.right - box.right;
    const sign = rtl ? -1 : 1;
    if (start < 0) {
      this.scrollLeft += sign * start;
    } else if (end < 0) {
      this.scrollLeft -= sign * end;
    }
    cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /**
   * Choose the cell at a place: shown as chosen, and `choose` raised.
   *
   * @param {IntervalPlace} place
   */
  #choose(place) {
    const cell = this.#rows[place.row]?.cells[place.column];
    if (!cell) {
      return;
    }
    this.#chosen = place;
    this.#render();
    /** @type {IntervalChoice} */
    const detail = { ...place, cell };
    this.dispatchEvent(new CustomEvent('choose', { bubbles: true, detail }));
  }

  /**
   * The place of the cell an event reached, or null.
   *
   * @param {EventTarget | null} target
   * @returns {IntervalPlace | null}
   */
  #placeOf(target) {
    const cell = target instanceof Element ? target.closest('td') : null;
    const row = cell?.parentElement;
    if (!cell || !(row instanceof HTMLTableRowElement)) {
      return null;
    }
    if (row.parentElement !== this.#body || cell.cellIndex === 0) {
      return null;
    }
    return { row: row.sectionRowIndex, column: cell.cellIndex - 1 };
  }

  /** @param {Event} event */
  handleEvent(event) {
    const place = this.#placeOf(event.target);
    if (place === null) {
      return;
    }
    if (event.type === 'focusin') {
      // A cell reached by the pointer or by assistive technology takes the tab
      // stop, and a cell the person is on keeps it while the rows change.
      this.#focusMoved = true;
      if (this.#focus?.row !== place.row || this.#focus.column !== place.column) {
        this.#move(place);
      }
      return;
    }
    if (event.type === 'click') {
      this.#move(place);
      this.#choose(place);
      return;
    }
    if (!(event instanceof KeyboardEvent) || event.altKey || event.metaKey) {
      return;
    }
    const rtl = getComputedStyle(this).direction === 'rtl';
    const step = STEPS[event.key];
    /** @type {IntervalPlace | null} */
    let next = null;
    if (step) {
      const [rows, columns] = step;
      next = { row: place.row + rows, column: place.column + (rtl ? -columns : columns) };
    } else if (event.key === 'Home') {
      next = { row: event.ctrlKey ? 0 : place.row, column: 0 };
    } else if (event.key === 'End') {
      next = {
        row: event.ctrlKey ? this.#rows.length - 1 : place.row,
        column: Number.MAX_SAFE_INTEGER,
      };
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.#choose(place);
      return;
    }
    if (next === null) {
      return;
    }
    event.preventDefault();
    this.#move(next);
  }
}
