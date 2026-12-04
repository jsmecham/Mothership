import { expect, test } from 'vite-plus/test';
import { nearestIndex } from '../../charts/nearest.js';

test('the nearest value, on either side', () => {
  const values = [0, 10, 20, 50];
  expect(nearestIndex(values, 12)).toBe(1);
  expect(nearestIndex(values, 17)).toBe(2);
  expect(nearestIndex(values, 20)).toBe(2);
  expect(nearestIndex(values, 34)).toBe(2);
  expect(nearestIndex(values, 36)).toBe(3);
});

test('beyond the ends it is the end, and halfway it is the lower', () => {
  const values = [0, 10, 20, 50];
  expect(nearestIndex(values, -100)).toBe(0);
  expect(nearestIndex(values, 1000)).toBe(3);
  expect(nearestIndex(values, 15)).toBe(1);
  expect(nearestIndex(values, 35)).toBe(2);
});

test('values that descend are searched as well', () => {
  const values = [50, 20, 10, 0];
  expect(nearestIndex(values, 12)).toBe(2);
  expect(nearestIndex(values, 36)).toBe(0);
  expect(nearestIndex(values, 1000)).toBe(0);
  expect(nearestIndex(values, -5)).toBe(3);
  // Halfway between 20 and 10: the lower value, 10.
  expect(nearestIndex(values, 15)).toBe(2);
});

test('one value is the nearest, and none has no index', () => {
  expect(nearestIndex([7], 0)).toBe(0);
  expect(nearestIndex([], 0)).toBe(-1);
});
