import { expect, test } from 'vite-plus/test';
import { niceDomain, niceTicks } from '../../charts/ticks.js';

test('ticks are the multiples of the step inside the domain', () => {
  expect(niceTicks(0, 100, 4)).toEqual([0, 20, 40, 60, 80, 100]);
  expect(niceTicks(-3.2, 7.9, 5)).toEqual([-2, 0, 2, 4, 6]);
  expect(niceTicks(7.9, -3.2, 5)).toEqual([-2, 0, 2, 4, 6]);
  expect(niceTicks(3, 3, 5)).toEqual([3]);
  expect(niceTicks(0, Number.NaN, 5)).toEqual([]);
});

test('a step below one gives ticks that print as written', () => {
  expect(niceTicks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  // 0.3 / 3 = 0.1; 3 × 0.1 would be 0.30000000000000004.
  expect(niceTicks(0, 0.3, 3)).toEqual([0, 0.1, 0.2, 0.3]);
  // 0.04 / 4 = 0.01.
  expect(niceTicks(0.25, 0.29, 4)).toEqual([0.25, 0.26, 0.27, 0.28, 0.29]);
});

test('a nice domain starts and ends on a tick', () => {
  // A step of 2 around -3.2..7.9.
  expect(niceDomain(-3.2, 7.9, 5)).toEqual([-4, 8]);
  // 0.72 / 4 = 0.18: a step of 0.2.
  expect(niceDomain(0.13, 0.85, 4)).toEqual([0, 1]);
  expect(niceDomain(0, 100, 4)).toEqual([0, 100]);
  expect(niceDomain(8, -4, 5)).toEqual([-4, 8]);
});

test('a nice domain is widened again where widening made the step coarser', () => {
  // 402 / 3 = 134: a step of 100 gives 0..500, whose own step is 200 (500 / 3 = 167), on which
  // 500 is no tick; 0..600 stands on its ticks.
  expect(niceDomain(98, 500, 3)).toEqual([0, 600]);
  expect(niceTicks(0, 600, 3)).toEqual([0, 200, 400, 600]);
  // 9.4 / 2 = 4.7: a step of 5 gives 0..10, and 10 / 2 is a step of 5 again.
  expect(niceDomain(0.3, 9.7, 2)).toEqual([0, 10]);
});

test('a domain of one value is widened around it', () => {
  expect(niceDomain(0, 0, 5)).toEqual([-1, 1]);
  expect(niceDomain(50, 50, 5)).toEqual([45, 55]);
  expect(niceDomain(-20, -20, 5)).toEqual([-22, -18]);
});
