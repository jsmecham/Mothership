// The chart's data as a table: one row per position, one column per series,
// which is what the table beside a chart shows, what its CSV holds and what the
// crosshair steps through.

/** @import { Point } from './series.js' */

/**
 * @typedef {object} Row
 * @property {number} x
 * @property {ReadonlyArray<Point | null>} points Each series' point at `x`, in
 *   the series' order; null where a series has none.
 */

/**
 * A row of the table with the labels of the marks at its position.
 *
 * @typedef {Row & { marks: ReadonlyArray<string> }} MarkedRow
 */

/**
 * The rows of the series: every position any of them has a value at,
 * ascending, with each series' point there. A gap is no value; of two points of
 * one series at one position, the later stands.
 *
 * @param {ReadonlyArray<{ points: ReadonlyArray<Point> }>} series
 * @returns {Array<Row>}
 */
export function rowsOf(series) {
  /** @type {Map<number, Array<Point | null>>} */
  const rows = new Map();
  series.forEach((one, column) => {
    for (const point of one.points) {
      if (!Number.isFinite(point.y) || !Number.isFinite(point.x)) {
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
 * The records as CSV (RFC 4180): the header first, one record per line, each
 * line ended.
 *
 * @param {ReadonlyArray<string>} header
 * @param {ReadonlyArray<ReadonlyArray<string | number | null>>} records
 */
export function csv(header, records) {
  return [header, ...records].map((record) => `${record.map(field).join(',')}\r\n`).join('');
}
