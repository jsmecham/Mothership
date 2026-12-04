import { expect, test } from 'vite-plus/test';
import { csv, rowsOf, withMarks } from '../../charts/table.js';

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

test('a gap is no value, and the later of two points at one position stands', () => {
  const points = [
    { x: 1, y: Number.NaN },
    { x: 2, y: 5 },
    { x: 2, y: 6 },
  ];
  expect(rowsOf([{ points }])).toEqual([{ x: 2, points: [{ x: 2, y: 6 }] }]);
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
