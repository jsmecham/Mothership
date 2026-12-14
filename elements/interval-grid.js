/**
 * @typedef {'none' | 'normal' | 'routine' | 'caution' | 'warning' | 'critical'} IntervalLevel
 * The levels of the default legend: `normal` and `routine` are quiet, `caution`,
 * `warning` and `critical` call for a look, and `none` is an interval not
 * recorded or not yet known. A page with a legend of its own names its levels
 * in their place, as the `Level` each of these types takes.
 */

/**
 * @template {string} [Level=IntervalLevel]
 * @typedef {object} IntervalCell One cell: an interval and how it went.
 * @property {number} from Where the interval starts.
 * @property {number} to Where it ends, not included.
 * @property {Level} level The level it is drawn by, carried as the cell's
 *   `data-level`: its color is the property `--interval-grid-level-<level>`.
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
 * @template {string} [Level=IntervalLevel]
 * @typedef {IntervalAxis & { cells: ReadonlyArray<IntervalCell<Level>> }} IntervalRow
 * One row: its label and its cells, one per column.
 */

/**
 * @template {string} [Level=IntervalLevel]
 * @typedef {object} IntervalLegendEntry One level of a legend, in the page's words.
 * @property {Level} level
 * @property {string} label What the level means, as the legend drawn says it.
 */

/**
 * @typedef {object} IntervalPlace A cell's place, each counted from 0.
 * @property {number} row
 * @property {number} column
 */

/**
 * @template {string} [Level=IntervalLevel]
 * @typedef {IntervalPlace & { cell: IntervalCell<Level> }} IntervalChoice What `choose` carries.
 */

/**
 * The levels of the default legend that have a color, in the order of their
 * places in it.
 *
 * @type {ReadonlyArray<string>}
 */
const LEVELS = ['normal', 'routine', 'caution', 'warning', 'critical'];

/** Every level of the default legend: a cell of one carries it as its class as well. */
const NAMED = new Set(['none', ...LEVELS]);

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
 * Draw an element, a cell or a legend's swatch, by a level: the level is its
 * `data-level`, its place in the legend, from one, is its `data-ordinal`, and it
 * is pointed at the two properties a page gives the level, its color and the
 * system color that stands for it under forced colors.
 *
 * @param {HTMLElement} element
 * @param {string} level
 * @param {number} place The level's place in the legend, or -1 where it has none.
 */
function levelOf(element, level, place) {
  attributeOf(element, 'data-ordinal', place < 0 ? null : String(place + 1));
  if (element.dataset.level === level) {
    return;
  }
  element.dataset.level = level;
  const name = CSS.escape(level);
  element.style.setProperty('--interval-grid-cell-level', `var(--interval-grid-level-${name})`);
  element.style.setProperty('--interval-grid-cell-forced', `var(--interval-grid-forced-${name})`);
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
 *
 * A level is a name, and its color is the page's to give: a cell of the level
 * `win` is filled with the property `--interval-grid-level-win`, and a level
 * given no color is an outline. The default legend gives `normal`, `routine`,
 * `caution`, `warning` and `critical` their colors and leaves `none` an outline.
 * A page with levels of its own names them, in order, as its `legend`, each with
 * the words for it, and the page's `<ul class="interval-grid-legend">` (or
 * `<ol>`) inside the element, where there is one, is filled with a swatch and
 * those words for each. Under forced colors a level is told from the others by
 * its place in the legend, which gives it one of six looks in the person's own
 * colors, or by the system color the page gives it as
 * `--interval-grid-forced-<level>`.
 *
 * @template {string} [Level=IntervalLevel]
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

  /** @type {ReadonlyArray<IntervalRow<Level>>} */
  #rows = [];
  /** @type {ReadonlyArray<IntervalAxis>} */
  #columns = [];
  /** @type {ReadonlyArray<IntervalLegendEntry<Level>> | null} */
  #legend = null;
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
    // The table comes first, so a legend the page placed inside follows it.
    if (this.#table.parentNode !== this) {
      this.prepend(this.#table);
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

  /**
   * The page's legend: its levels in order, each with its words, or null for
   * the default legend, which has no words and so is not drawn.
   */
  get legend() {
    return this.#legend;
  }

  set legend(legend) {
    this.#legend = legend;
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

  /** The levels the legend names, in the order of their places in it. */
  get #levels() {
    return this.#legend?.map((entry) => entry.level) ?? LEVELS;
  }

  /**
   * Fill the page's list inside the grid, where there is one, with an item for
   * each level its legend names: a swatch drawn as a cell of the level is,
   * hidden from a person who hears the words after it, and those words.
   */
  #key() {
    const list = this.querySelector('ul.interval-grid-legend, ol.interval-grid-legend');
    if (!list) {
      return;
    }
    const entries = this.#legend ?? [];
    while (list.children.length > entries.length) {
      list.lastElementChild?.remove();
    }
    while (list.children.length < entries.length) {
      const swatch = document.createElement('span');
      swatch.className = 'interval-grid-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      const item = document.createElement('li');
      item.append(swatch, document.createElement('span'));
      list.append(item);
    }
    entries.forEach((entry, place) => {
      const [swatch, words] = list.children[place].children;
      if (swatch instanceof HTMLElement && words) {
        levelOf(swatch, entry.level, place);
        textOf(words, entry.label);
      }
    });
  }

  /** The rows and columns, their cells reused where the grid keeps its shape. */
  #render() {
    const width = this.#width;
    const levels = this.#levels;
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
        levelOf(element, cell.level, levels.indexOf(cell.level));
        attributeOf(element, 'class', NAMED.has(cell.level) ? cell.level : null);
        attributeOf(element, 'aria-label', cell.label);
        const chosen = this.#chosen?.row === r && this.#chosen.column === c;
        attributeOf(element, 'aria-selected', String(chosen));
        const focusable = this.#focus?.row === r && this.#focus.column === c;
        attributeOf(element, 'tabindex', focusable ? '0' : '-1');
      });
    });
    this.#key();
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
    /** @type {IntervalChoice<Level>} */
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
