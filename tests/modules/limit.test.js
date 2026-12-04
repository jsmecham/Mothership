import { expect, test } from 'vite-plus/test';
import { clampToDomain, limitedDomain } from '../../charts/limit.js';

test('with no limit the nice domain stands', () => {
  expect(limitedDomain([0, 100], null)).toEqual([0, 100]);
});

test('a limit narrows the nice domain, given either way round', () => {
  expect(limitedDomain([0, 100], [10, 60])).toEqual([10, 60]);
  expect(limitedDomain([0, 100], [60, 10])).toEqual([10, 60]);
});

test('a limit beyond the nice domain leaves the nice domain whole', () => {
  expect(limitedDomain([20, 80], [0, 100])).toEqual([20, 80]);
  expect(limitedDomain([20, 80], [50, 100])).toEqual([50, 80]);
  expect(limitedDomain([20, 80], [0, 50])).toEqual([20, 50]);
});

test('a value is held to the interval, and one inside it is unchanged', () => {
  expect(clampToDomain(5, 0, 1)).toBe(1);
  expect(clampToDomain(-5, 0, 1)).toBe(0);
  expect(clampToDomain(0.5, 0, 1)).toBe(0.5);
  expect(clampToDomain(0, 0, 1)).toBe(0);
  expect(clampToDomain(1, 0, 1)).toBe(1);
});
