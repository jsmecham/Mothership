import { expect, test } from 'vite-plus/test';
import { valued } from '../../charts/gap.js';

test('a point has a value where its value is a finite number', () => {
  expect(valued({ x: 1, y: 5 })).toBe(true);
  expect(valued({ x: 1, y: 0 })).toBe(true);
  expect(valued({ x: 1, y: -2.5 })).toBe(true);
});

test('a point with no value, and no point, is a gap', () => {
  expect(valued({ x: 1, y: null })).toBe(false);
  expect(valued({ x: 1, y: Number.NaN })).toBe(false);
  expect(valued({ x: 1, y: Number.POSITIVE_INFINITY })).toBe(false);
  expect(valued(null)).toBe(false);
  expect(valued(undefined)).toBe(false);
});
