import { expect, test } from 'vite-plus/test';
import { downsample } from '../../charts/downsample.js';

/** @param {ReadonlyArray<number>} values */
const series = (values) => values.map((y, x) => ({ x, y }));

test('a series no longer than four points a column is returned as it is', () => {
  const points = series([3, 1, 4, 1, 5, 9, 2, 6]);
  expect(downsample(points, 2, 0, 8)).toBe(points);
  expect(downsample(points, 0, 0, 8)).toBe(points);
  expect(downsample(points, 1, 5, 5)).toBe(points);
});

test('a column keeps its first, lowest, highest and last point, in order', () => {
  // One column over six points: first 3, lowest the first 1, highest and last 9.
  const points = series([3, 1, 4, 1, 5, 9]);
  expect(downsample(points, 1, 0, 6)).toEqual([
    { x: 0, y: 3 },
    { x: 1, y: 1 },
    { x: 5, y: 9 },
  ]);
});

test('each column is reduced on its own', () => {
  // Two columns over 0..12: positions 0 to 5 and 6 to 11.
  const points = series([5, 9, 1, 5, 5, 6, 2, 2, 8, 0, 3, 3]);
  expect(downsample(points, 2, 0, 12)).toEqual([
    { x: 0, y: 5 },
    { x: 1, y: 9 },
    { x: 2, y: 1 },
    { x: 5, y: 6 },
    { x: 6, y: 2 },
    { x: 8, y: 8 },
    { x: 9, y: 0 },
    { x: 11, y: 3 },
  ]);
});

test('a spike survives however many points surround it', () => {
  const values = Array.from({ length: 10_000 }, () => 1);
  values[4321] = 100;
  const sampled = downsample(series(values), 100, 0, 10_000);
  expect(sampled).toContainEqual({ x: 4321, y: 100 });
  // A flat column keeps its first and its last point; the spike's keeps the spike too.
  expect(sampled).toHaveLength(201);
});

test('a gap is kept, and splits its column', () => {
  const points = series([1, 2, Number.NaN, 4, 5, 6]);
  expect(downsample(points, 1, 0, 6)).toEqual([
    { x: 0, y: 1 },
    { x: 1, y: 2 },
    { x: 2, y: Number.NaN },
    { x: 3, y: 4 },
    { x: 5, y: 6 },
  ]);
  // A gap whose value is null is kept the same way, and is neither a column's lowest nor its highest.
  const missing = points.map((point) => (Number.isNaN(point.y) ? { ...point, y: null } : point));
  expect(downsample(missing, 1, 0, 6)).toEqual([
    { x: 0, y: 1 },
    { x: 1, y: 2 },
    { x: 2, y: null },
    { x: 3, y: 4 },
    { x: 5, y: 6 },
  ]);
});

test('a domain and points that run backwards are reduced the same way', () => {
  // Positions 11 down to 0 on a domain from 12 down to 0: two columns, 11..7 and 6..0.
  const points = [5, 9, 1, 5, 5, 6, 2, 2, 8, 0, 3, 3].map((y, i) => ({ x: 11 - i, y }));
  expect(downsample(points, 2, 12, 0)).toEqual([
    { x: 11, y: 5 },
    { x: 10, y: 9 },
    { x: 9, y: 1 },
    { x: 7, y: 5 },
    { x: 6, y: 6 },
    { x: 3, y: 8 },
    { x: 2, y: 0 },
    { x: 0, y: 3 },
  ]);
});

test('points beyond the domain fall in its end columns', () => {
  const points = series([0, 9, 1, 8, 2, 7, 3, 6, 4, 5]);
  // The domain covers positions 4 to 6: the five before it share the first column.
  expect(downsample(points, 2, 4, 6)).toEqual([
    { x: 0, y: 0 },
    { x: 1, y: 9 },
    { x: 4, y: 2 },
    { x: 5, y: 7 },
    { x: 6, y: 3 },
    { x: 9, y: 5 },
  ]);
});
