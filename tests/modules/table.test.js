import { expect, test } from 'vite-plus/test';
import { addPoint, csv, csvRecord, rowsOf, withMarks } from '../../charts/table.js';

test('one row per position, with each series point there', () => {
  const a = [
    { x: 1, y: 10 },
    { x: 2, y: 20 },
  ];
  const b = [
    { x: 2, y: 200 },
    { x: 3, y: 300 },
  ];
  expect(rowsOf([{ points: a }, { points: b }])).toEqual([
    { x: 1, points: [{ x: 1, y: 10 }, null] },
    {
      x: 2,
      points: [
        { x: 2, y: 20 },
        { x: 2, y: 200 },
      ],
    },
    { x: 3, points: [null, { x: 3, y: 300 }] },
  ]);
  expect(rowsOf([])).toEqual([]);
});

test('a gap has its row, and the later of two points at one position stands', () => {
  const points = [
    { x: 1, y: Number.NaN },
    { x: 2, y: 5 },
    { x: 2, y: 6 },
    { x: 3, y: 7 },
    { x: 3, y: null },
    { x: Number.NaN, y: 8 },
  ];
  expect(rowsOf([{ points }, { points: [{ x: 3, y: 30 }] }])).toEqual([
    { x: 1, points: [{ x: 1, y: Number.NaN }, null] },
    { x: 2, points: [{ x: 2, y: 6 }, null] },
    {
      x: 3,
      points: [
        { x: 3, y: null },
        { x: 3, y: 30 },
      ],
    },
  ]);
});

test('a gap appended at the end of the rows adds its row, or takes the value of the last', () => {
  const points = [{ x: 1, y: 10 }];
  const rows = rowsOf([{ points }]);
  expect(addPoint(rows, { x: 2, y: null }, 0, 1, false)).toBe(1);
  expect(addPoint(rows, { x: 3, y: 30 }, 0, 1, false)).toBe(2);
  expect(addPoint(rows, { x: 3, y: null }, 0, 1, false)).toBe(2);
  expect(rows).toEqual(
    rowsOf([{ points: [...points, { x: 2, y: null }, { x: 3, y: 30 }, { x: 3, y: null }] }]),
  );
  expect(rows.map((row) => row.points[0]?.y)).toEqual([10, null, null]);
});

test('a CSV quotes what would break a record', () => {
  expect(
    csv(
      ['at', 'Index, close', 'Said "ask"'],
      [
        ['2026-05-01T12:00:00.000Z', 1.5, null],
        ['two\nlines', -2, 0],
      ],
    ),
  ).toBe(
    'at,"Index, close","Said ""ask"""\r\n2026-05-01T12:00:00.000Z,1.5,\r\n"two\nlines",-2,0\r\n',
  );
  expect(csv(['x'], [])).toBe('x\r\n');
  // A CSV is its records, one after another.
  expect(csvRecord(['x', 'Said "ask"']) + csvRecord([1, null])).toBe(
    csv(['x', 'Said "ask"'], [[1, null]]),
  );
});

test('a point appended at the end of the rows adds a row, or joins the last', () => {
  const rows = rowsOf([{ points: [{ x: 1, y: 10 }] }, { points: [{ x: 2, y: 200 }] }]);
  const [first, second] = rows;
  // Beyond the last position: a row of its own, with no other series' point.
  expect(addPoint(rows, { x: 3, y: 30 }, 0, 2, false)).toBe(2);
  expect(rows[2]).toEqual({ x: 3, points: [{ x: 3, y: 30 }, null] });
  // At the last position: the row is made anew with the point, and the later of two stands.
  const third = rows[2];
  expect(addPoint(rows, { x: 3, y: 300 }, 1, 2, false)).toBe(2);
  expect(addPoint(rows, { x: 3, y: 31 }, 0, 2, false)).toBe(2);
  expect(rows[2]).toEqual({
    x: 3,
    points: [
      { x: 3, y: 31 },
      { x: 3, y: 300 },
    ],
  });
  expect(rows[2]).not.toBe(third);
  expect(third).toEqual({ x: 3, points: [{ x: 3, y: 30 }, null] });
  // Before the last position the rows are left as they are, to be made anew.
  expect(addPoint(rows, { x: 2, y: 20 }, 0, 2, false)).toBe(-1);
  expect(addPoint(rows, { x: Number.NaN, y: 20 }, 0, 2, false)).toBe(-1);
  expect(rows).toHaveLength(3);
  expect(rows[0]).toBe(first);
  expect(rows[1]).toBe(second);
  // What was added is what the rows of all the points are.
  expect(rows).toEqual(
    rowsOf([
      {
        points: [
          { x: 1, y: 10 },
          { x: 3, y: 31 },
        ],
      },
      {
        points: [
          { x: 2, y: 200 },
          { x: 3, y: 300 },
        ],
      },
    ]),
  );
  // With no row yet the first point makes one.
  /** @type {ReturnType<typeof rowsOf>} */
  const none = [];
  expect(addPoint(none, { x: 5, y: 1 }, 0, 1, false)).toBe(0);
  expect(none).toEqual([{ x: 5, points: [{ x: 5, y: 1 }] }]);
});

test('on an axis that runs backwards a point is at the end where its position is lower', () => {
  const rows = rowsOf([{ points: [{ x: 300, y: 1 }] }, { points: [{ x: 240, y: 2 }] }]).reverse();
  expect(addPoint(rows, { x: 180, y: 3 }, 0, 2, true)).toBe(2);
  expect(addPoint(rows, { x: 240, y: 4 }, 0, 2, true)).toBe(-1);
  expect(rows.map((row) => row.x)).toEqual([300, 240, 180]);
});

test('a row of a mark alone takes the point appended at its position, and keeps its marks', () => {
  const rows = withMarks(
    rowsOf([{ points: [{ x: 1, y: 10 }] }]),
    [{ x: 2, label: 'Sent' }],
    1,
    false,
  );
  expect(addPoint(rows, { x: 2, y: 20 }, 0, 1, false)).toBe(1);
  expect(rows[1]).toEqual({ x: 2, points: [{ x: 2, y: 20 }], marks: ['Sent'] });
});

test('the marks are named in the row of their position, or in a row of their own', () => {
  const rows = rowsOf([
    {
      points: [
        { x: 1, y: 10 },
        { x: 3, y: 30 },
      ],
    },
  ]);
  const marks = [
    { x: 3, label: 'Sent' },
    { x: 2, label: 'Refused' },
    { x: 3, label: 'Filled' },
    { x: Number.NaN, label: 'Nowhere' },
  ];
  expect(withMarks(rows, marks, 1, false)).toEqual([
    { x: 1, points: [{ x: 1, y: 10 }], marks: [] },
    { x: 2, points: [null], marks: ['Refused'] },
    { x: 3, points: [{ x: 3, y: 30 }], marks: ['Sent', 'Filled'] },
  ]);
  // On an axis that runs backwards the rows run from the highest position.
  expect(withMarks(rows.toReversed(), marks, 1, true).map((row) => row.x)).toEqual([3, 2, 1]);
  expect(withMarks(rows, [], 1, false)).toEqual(rows.map((row) => ({ ...row, marks: [] })));
});
