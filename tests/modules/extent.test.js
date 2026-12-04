import { expect, test } from 'vite-plus/test';
import { extent } from '../../charts/extent.js';

test('the extent is the lowest and the highest finite value', () => {
  expect(extent([3, -1, 4, 1, 5])).toEqual([-1, 5]);
  expect(extent([2])).toEqual([2, 2]);
  expect(extent([Number.NaN, 7, Number.POSITIVE_INFINITY, 2])).toEqual([2, 7]);
  expect(extent([])).toBeNull();
  expect(extent([Number.NaN])).toBeNull();
});
