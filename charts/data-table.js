// The page's `<table>` and `<a download>` inside a chart, kept filled with the
// chart's data.
//
// They are filled whenever the data changed, unless a disclosure inside the
// chart holds them closed: then they are filled as it opens, which the chart
// hears. What is asked is whether the disclosure is open, never whether the
// table can be seen, so a disclosure that shows its content over a moment needs
// no waiting, and a table hidden any other way, which no event announces the
// end of, is simply always current.
//
// A chart whose data grows says from which row on its data changed, and what
// was filled before that row is kept: the table's rows stay the elements they
// are, with the changed ones written again and the new ones added after them,
// and the CSV is the file it was up to there with the records after it. So
// the chart writes what arrived, however much it holds. A table that is no
// longer as it was left, such as one a page replaced, is filled whole.

/**
 * What a chart's table and CSV are made of, read when they are filled.
 *
 * @typedef {object} DataSource
 * @property {() => ReadonlyArray<string>} head The table's column headings.
 * @property {(from: number) => ReadonlyArray<ReadonlyArray<string>>} records
 *   The table's rows from the `from`th on, the first cell of each its heading.
 * @property {() => string} csv The CSV, whole.
 * @property {(from: number) => ReadonlyArray<string> | null} csvRecords The
 *   CSV's records from the `from`th on, each ended: the header is the first,
 *   and the table's row `n` the record `n + 1`. Null from a chart whose CSV is
 *   only ever made whole.
 */

/**
 * The CSV's records before the last, as the file they were last made into:
 * the last is left out, since the next point may be at its position.
 *
 * @typedef {object} Kept
 * @property {Blob} file
 * @property {number} count How many records the file holds.
 */

const CSV = { type: 'text/csv' };

/**
 * Fills a table's head with `head`, one column heading each, unless the page
 * wrote a head of its own.
 *
 * @param {HTMLTableElement} table
 * @param {ReadonlyArray<string>} head
 */
function fillHead(table, head) {
  if (table.tHead && !table.tHead.hasAttribute('data-chart')) {
    return;
  }
  const section = table.tHead ?? table.createTHead();
  section.setAttribute('data-chart', '');
  const row = document.createElement('tr');
  for (const label of head) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    row.append(cell);
  }
  section.replaceChildren(row);
}

/**
 * Writes a record into a row, whose first cell is the row's heading. The cells
 * the row has are kept, and written only where they read otherwise.
 *
 * @param {HTMLTableRowElement} row
 * @param {ReadonlyArray<string>} record
 */
function fillRow(row, record) {
  record.forEach((value, index) => {
    let cell = row.cells[index];
    if (!cell) {
      cell = document.createElement(index === 0 ? 'th' : 'td');
      if (index === 0) {
        cell.scope = 'row';
      }
      row.append(cell);
    }
    if (cell.textContent !== value) {
      cell.textContent = value;
    }
  });
  while (row.cells.length > record.length) {
    row.lastElementChild?.remove();
  }
}

/**
 * The last `count` rows of a table's body, in their order; null where it does
 * not end in that many rows.
 *
 * @param {HTMLTableSectionElement} body
 * @param {number} count
 */
function lastRows(body, count) {
  /** @type {Array<HTMLTableRowElement>} */
  const rows = [];
  let row = body.lastElementChild;
  while (rows.length < count) {
    if (!(row instanceof HTMLTableRowElement)) {
      return null;
    }
    rows.unshift(row);
    row = row.previousElementSibling;
  }
  return rows;
}

/**
 * Whether no `<details>` between the element and the chart holding it is
 * closed.
 *
 * @param {Element} element
 * @param {Element} host
 */
function disclosed(element, host) {
  for (let at = element.parentElement; at && at !== host; at = at.parentElement) {
    if (at instanceof HTMLDetailsElement && !at.open) {
      return false;
    }
  }
  return true;
}

export class DataTable {
  /** @type {HTMLElement} */
  #host;
  /** @type {DataSource} */
  #source;
  /** The first of the table's rows that is out of date: none where it is past them all. */
  #tableFrom = 0;
  /** The first of the CSV's records that is out of date. */
  #downloadFrom = 0;
  /**
   * The table's body as it was last filled, how many rows it was given and the
   * last of them: what a body still has to be for its rows to be kept.
   *
   * @type {HTMLTableSectionElement | null}
   */
  #body = null;
  #count = 0;
  /** @type {Element | null} */
  #last = null;
  /** @type {Kept | null} */
  #kept = null;
  /** @type {string | null} */
  #download = null;

  /**
   * @param {HTMLElement} host
   * @param {DataSource} source
   */
  constructor(host, source) {
    this.#host = host;
    this.#source = source;
  }

  /**
   * Fills the table and the link as a disclosure inside the chart opens, until
   * the signal ends.
   *
   * @param {AbortSignal} signal
   */
  listen(signal) {
    // `toggle` does not bubble, so it is heard on its way down to the disclosure.
    this.#host.addEventListener('toggle', () => this.fill(), { signal, capture: true });
  }

  /** The data or how it reads changed: the table and the CSV are out of date. */
  stale() {
    this.#tableFrom = 0;
    this.#downloadFrom = 0;
  }

  /**
   * The data changed from the table's row `index` on, a row changed or added,
   * and the rows before it are as they were: the table and the CSV are out of
   * date from there.
   *
   * @param {number} index
   */
  staleFrom(index) {
    this.#tableFrom = Math.min(this.#tableFrom, index);
    this.#downloadFrom = Math.min(this.#downloadFrom, index + 1);
  }

  /**
   * Brings the page's `<a download>` and `<table>` inside the chart up to
   * date, each unless it is current or in a closed disclosure: the link is
   * given the address of the CSV, and the table its head and its rows.
   */
  fill() {
    const link = this.#host.querySelector('a[download]');
    if (
      this.#downloadFrom !== Infinity &&
      link instanceof HTMLAnchorElement &&
      disclosed(link, this.#host)
    ) {
      const file = this.#file(this.#downloadFrom);
      this.#downloadFrom = Infinity;
      if (this.#download !== null) {
        URL.revokeObjectURL(this.#download);
      }
      this.#download = URL.createObjectURL(file);
      link.href = this.#download;
    }
    const table = this.#host.querySelector('table');
    if (this.#tableFrom === Infinity || !table || !disclosed(table, this.#host)) {
      return;
    }
    this.#fillRows(table, this.#tableFrom);
    this.#tableFrom = Infinity;
  }

  /**
   * The CSV as a file, its records from the `from`th on read anew. The
   * records kept from the last file are in this one as they are, without
   * being copied: a file made of another holds that one's bytes.
   *
   * @param {number} from
   */
  #file(from) {
    const kept = this.#kept && this.#kept.count <= from ? this.#kept : null;
    const records = this.#source.csvRecords(kept?.count ?? 0);
    if (!records) {
      this.#kept = null;
      return new Blob([this.#source.csv()], CSV);
    }
    const before = records.slice(0, -1);
    const file =
      kept && before.length === 0 ? kept.file : new Blob([...(kept ? [kept.file] : []), ...before]);
    this.#kept = { file, count: (kept?.count ?? 0) + before.length };
    return new Blob([file, ...records.slice(-1)], CSV);
  }

  /**
   * Fills the table's rows from the `from`th on. The rows before it are kept
   * where the body is as it was left: the same body, ending in the same row.
   * Any other is given its head and all its rows.
   *
   * @param {HTMLTableElement} table
   * @param {number} from
   */
  #fillRows(table, from) {
    const left = table.tBodies[0];
    const stale =
      left &&
      left === this.#body &&
      left.lastElementChild === this.#last &&
      from > 0 &&
      from <= this.#count
        ? lastRows(left, this.#count - from)
        : null;
    if (!stale) {
      fillHead(table, this.#source.head());
    }
    const body = left ?? table.createTBody();
    if (!stale) {
      body.replaceChildren();
    }
    const first = stale ? from : 0;
    const records = this.#source.records(first);
    const added = document.createDocumentFragment();
    records.forEach((record, index) => {
      let row = stale?.[index];
      if (!row) {
        row = document.createElement('tr');
        added.append(row);
      }
      fillRow(row, record);
    });
    for (const row of stale?.slice(records.length) ?? []) {
      row.remove();
    }
    body.append(added);
    this.#body = body;
    this.#count = first + records.length;
    this.#last = body.lastElementChild;
  }

  /** Gives up the CSV's address, when the chart leaves the document. */
  release() {
    if (this.#download !== null) {
      URL.revokeObjectURL(this.#download);
    }
    this.#download = null;
    this.#downloadFrom = 0;
  }
}
