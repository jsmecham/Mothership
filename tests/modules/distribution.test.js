import { expect, test } from 'vite-plus/test';
import { binCount, bins, quantile } from '../../charts/distribution.js';

test('values are counted into bins of equal width, the last holding its end', () => {
  // Four bins of 2.5 across 0..10.
  expect(bins([0, 1, 2.4, 2.5, 5, 9.9, 10], 0, 10, 4)).toEqual([
    { from: 0, to: 2.5, count: 3 },
    { from: 2.5, to: 5, count: 1 },
    { from: 5, to: 7.5, count: 1 },
    { from: 7.5, to: 10, count: 2 },
  ]);
});

test('a value outside the span is counted at its end, and one that is no number nowhere', () => {
  expect(bins([-5, 0.5, 99, Number.NaN], 0, 2, 2)).toEqual([
    { from: 0, to: 1, count: 2 },
    { from: 1, to: 2, count: 1 },
  ]);
  expect(bins([], 0, 2, 2).map((bin) => bin.count)).toEqual([0, 0]);
  expect(bins([1], 3, 3, 4)).toEqual([]);
});

test('the bins suit the number of values', () => {
  expect(binCount(0)).toBe(5);
  expect(binCount(16)).toBe(5);
  // The root of 200 is 14.1.
  expect(binCount(200)).toBe(15);
  expect(binCount(10_000)).toBe(40);
});

test('a quantile falls between two values in proportion', () => {
  const values = [4, 1, 3, 2];
  expect(quantile(values, 0.5)).toBe(2.5);
  expect(quantile(values, 0)).toBe(1);
  expect(quantile(values, 1)).toBe(4);
  // Nine tenths of the way along three steps: 2.7 steps, 0.7 from 3 to 4.
  expect(quantile(values, 0.9)).toBeCloseTo(3.7, 12);
  // Of 1..11 the ninth decile is the tenth value.
  expect(quantile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 0.9)).toBe(10);
  expect(quantile([7], 0.3)).toBe(7);
  expect(quantile([], 0.5)).toBeNaN();
  expect(quantile([Number.NaN, 5], 0.5)).toBe(5);
});
