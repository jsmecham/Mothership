// The chart's data as a table: one row per position, one column per series,
// which is what the table beside a chart shows, what its CSV holds and what the
// crosshair steps through. A gap has its row as a value has, so the table says
// where a series was interrupted.

/** @import { Point } from './series.js' */

/**
 * @typedef {object} Row
 * @property {number} x
 * @property {ReadonlyArray<Point | null>} points Each series' point at `x`, in
 *   the series' order, a gap as much as a value; null where a series has
 *   none.
 * @property {ReadonlyArray<string>} [marks] The labels of the marks at `x`,
 *   among rows that name the marks.
 */

/**
 * A row of the table with the labels of the marks at its position.
 *
 * @typedef {Row & { marks: ReadonlyArray<string> }} MarkedRow
 */

/**
 * The rows of the series: every position any of them has a point at, a value
 * or a gap, ascending, with each series' point there. Of two points of one
 * series at one position, the later stands. A point at a position that is not
 * finite is left out.
 *
 * @param {ReadonlyArray<{ points: ReadonlyArray<Point> }>} series
 * @returns {Array<Row>}
 */
export function rowsOf(series) {
  /** @type {Map<number, Array<Point | null>>} */
  const rows = new Map();
  series.forEach((one, column) => {
    for (const point of one.points) {
      if (!Number.isFinite(point.x)) {
        continue;
      }
      let row = rows.get(point.x);
      if (!row) {
        row = series.map(() => null);
        rows.set(point.x, row);
      }
      row[column] = point;
    }
  });
  return [...rows.entries()].toSorted(([a], [b]) => a - b).map(([x, points]) => ({ x, points }));
}

/**
 * Puts a point appended to the series in column `column`, of `count`, into
 * rows already made, where it comes at their end: a position beyond the last
 * row's, in the rows' order, adds a row, and the last row's own position gives
 * that row the point, as a row made in its place. The rows before the one
 * returned are as they were.
 *
 * @param {Array<Row>} rows In their order: ascending, or with `descending`
 *   the other way.
 * @param {Point} point A value or a gap, at a position.
 * @param {number} column
 * @param {number} count
 * @param {boolean} descending
 * @returns {number} The index of the row added or made anew; -1 where the
 *   point comes before the last row, which leaves the rows as they are.
 */
export function addPoint(rows, point, column, count, descending) {
  const last = rows.at(-1);
  if (last && last.x === point.x) {
    rows[rows.length - 1] = { ...last, points: last.points.with(column, point) };
    return rows.length - 1;
  }
  if (last && !(descending ? point.x < last.x : point.x > last.x)) {
    return -1;
  }
  rows.push({
    x: point.x,
    points: Array.from({ length: count }, (_, index) => (index === column ? point : null)),
  });
  return rows.length - 1;
}

/**
 * The rows with the marks beside them: the label of a mark at a row's position
 * is written in that row, and a mark at a position no series has a value at
 * has a row of its own with no value (`count` empty points), among the others
 * in their order, ascending or with `descending` the other way. A mark at a
 * position that is not finite is left out.
 *
 * @param {ReadonlyArray<Row>} rows
 * @param {ReadonlyArray<{ x: number, label: string }>} marks
 * @param {number} count
 * @param {boolean} descending
 * @returns {Array<MarkedRow>}
 */
export function withMarks(rows, marks, count, descending) {
  /** @type {Map<number, Array<string>>} */
  const labels = new Map();
  for (const mark of marks) {
    if (!Number.isFinite(mark.x)) {
      continue;
    }
    const at = labels.get(mark.x);
    if (at) {
      at.push(mark.label);
    } else {
      labels.set(mark.x, [mark.label]);
    }
  }
  /** @type {Array<MarkedRow>} */
  const marked = rows.map((row) => ({ ...row, marks: labels.get(row.x) ?? [] }));
  const positions = new Set(rows.map((row) => row.x));
  for (const [x, at] of labels) {
    if (!positions.has(x)) {
      marked.push({ x, points: Array.from({ length: count }, () => null), marks: at });
    }
  }
  return marked.toSorted((a, b) => (descending ? b.x - a.x : a.x - b.x));
}

/**
 * One field of a CSV record (RFC 4180): quoted where it holds a comma, a quote
 * or a line break.
 *
 * @param {string | number | null} value
 */
function field(value) {
  if (value === null) {
    return '';
  }
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * One record of a CSV (RFC 4180), ended as each is.
 *
 * @param {ReadonlyArray<string | number | null>} record
 */
export function csvRecord(record) {
  return `${record.map(field).join(',')}\r\n`;
}

/**
 * The records as CSV (RFC 4180): the header first, one record per line, each
 * line ended.
 *
 * @param {ReadonlyArray<string>} header
 * @param {ReadonlyArray<ReadonlyArray<string | number | null>>} records
 */
export function csv(header, records) {
  return [header, ...records].map(csvRecord).join('');
}
