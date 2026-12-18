import { expect, test } from 'vite-plus/test';
import { niceDomain, niceTicks } from '../../charts/ticks.js';

test('ticks are the multiples of the step inside the domain, in at most so many parts', () => {
  // Steps of 10 and 20 make more than four parts of 0..100; 25 makes four.
  expect(niceTicks(0, 100, 4)).toEqual([0, 25, 50, 75, 100]);
  expect(niceTicks(0, 100, 5)).toEqual([0, 20, 40, 60, 80, 100]);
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
  // A step of 2 makes six parts of -4..8; 5 makes three of -5..10.
  expect(niceDomain(-3.2, 7.9, 6)).toEqual([-4, 8]);
  expect(niceDomain(-3.2, 7.9, 5)).toEqual([-5, 10]);
  // A step of 0.2 makes five parts of 0..1, and 0.25 four.
  expect(niceDomain(0.13, 0.85, 4)).toEqual([0, 1]);
  expect(niceTicks(0, 1, 4)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  expect(niceDomain(0, 100, 4)).toEqual([0, 100]);
  expect(niceDomain(8, -4, 6)).toEqual([-4, 8]);
});

test('a nice domain is the narrowest the steps that fit make, and its ticks are on its ends', () => {
  // In three parts a step of 200 makes 0..600, and 250 the narrower 0..500, named from end to end.
  expect(niceDomain(98, 500, 3)).toEqual([0, 500]);
  expect(niceTicks(0, 500, 3)).toEqual([0, 250, 500]);
  // 9.4 / 2 = 4.7: a step of 5 gives 0..10.
  expect(niceDomain(0.3, 9.7, 2)).toEqual([0, 10]);
});

test('a nice domain hugs values just past a round number', () => {
  // A line just below -50, another near 40, and zero: steps of 20 in six parts, not 50 to -100.
  expect(niceDomain(-52.4, 41.8, 6)).toEqual([-60, 60]);
  expect(niceTicks(-60, 60, 6)).toEqual([-60, -40, -20, 0, 20, 40, 60]);
  // Where 20 needs more parts than there is room for, 25 fits before 50.
  expect(niceDomain(-55, 70, 6)).toEqual([-75, 75]);
  expect(niceTicks(-75, 75, 6)).toEqual([-75, -50, -25, 0, 25, 50, 75]);
  // In four parts: steps of 20 where they fit, else 25, before 50 would take the axis to -100.
  expect(niceDomain(-52.4, 3, 4)).toEqual([-60, 20]);
  expect(niceDomain(-52.4, 24, 4)).toEqual([-75, 25]);
});

test('a step of 2.5 below one prints as written', () => {
  expect(niceDomain(0.02, 0.71, 3)).toEqual([0, 0.75]);
  expect(niceTicks(0, 0.75, 3)).toEqual([0, 0.25, 0.5, 0.75]);
  expect(niceTicks(0, 0.075, 3)).toEqual([0, 0.025, 0.05, 0.075]);
});

test('a domain of one value is widened around it', () => {
  expect(niceDomain(0, 0, 5)).toEqual([-1, 1]);
  expect(niceDomain(50, 50, 5)).toEqual([45, 55]);
  expect(niceDomain(-20, -20, 5)).toEqual([-22, -18]);
});
