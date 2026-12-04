// The page's `<table>` and `<a download>` inside a chart, kept filled with the
// chart's data.
//
// They are filled whenever the data changed, unless a disclosure inside the
// chart holds them closed: then they are filled as it opens, which the chart
// hears. What is asked is whether the disclosure is open, never whether the
// table can be seen, so a disclosure that shows its content over a moment needs
// no waiting, and a table hidden any other way, which no event announces the
// end of, is simply always current.

/**
 * What a chart's table and CSV are made of, read when they are filled.
 *
 * @typedef {object} DataSource
 * @property {() => ReadonlyArray<string>} head The table's column headings.
 * @property {() => ReadonlyArray<ReadonlyArray<string>>} records The table's
 *   rows, the first cell of each its heading.
 * @property {() => string} csv
 */

/**
 * Fills a table: a head of `head`, one column heading each, unless the page
 * wrote a head of its own, and a row per record, whose first cell is the row's
 * heading.
 *
 * @param {HTMLTableElement} table
 * @param {ReadonlyArray<string>} head
 * @param {ReadonlyArray<ReadonlyArray<string>>} records
 */
function fillTable(table, head, records) {
  if (!table.tHead || table.tHead.hasAttribute('data-chart')) {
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
  const body = table.tBodies[0] ?? table.createTBody();
  body.replaceChildren(
    ...records.map((record) => {
      const row = document.createElement('tr');
      record.forEach((value, index) => {
        const cell = document.createElement(index === 0 ? 'th' : 'td');
        if (index === 0) {
          cell.scope = 'row';
        }
        cell.textContent = value;
        row.append(cell);
      });
      return row;
    }),
  );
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
  #tableStale = true;
  #downloadStale = true;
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
    this.#tableStale = true;
    this.#downloadStale = true;
  }

  /**
   * Brings the page's `<a download>` and `<table>` inside the chart up to
   * date, each unless it is current or in a closed disclosure: the link is
   * given the address of the CSV, and the table its head and its rows.
   */
  fill() {
    const link = this.#host.querySelector('a[download]');
    if (this.#downloadStale && link instanceof HTMLAnchorElement && disclosed(link, this.#host)) {
      this.#downloadStale = false;
      if (this.#download !== null) {
        URL.revokeObjectURL(this.#download);
      }
      this.#download = URL.createObjectURL(new Blob([this.#source.csv()], { type: 'text/csv' }));
      link.href = this.#download;
    }
    const table = this.#host.querySelector('table');
    if (!this.#tableStale || !table || !disclosed(table, this.#host)) {
      return;
    }
    this.#tableStale = false;
    fillTable(table, this.#source.head(), this.#source.records());
  }

  /** Gives up the CSV's address, when the chart leaves the document. */
  release() {
    if (this.#download !== null) {
      URL.revokeObjectURL(this.#download);
    }
    this.#download = null;
    this.#downloadStale = true;
  }
}
