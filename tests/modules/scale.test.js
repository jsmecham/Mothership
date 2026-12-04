import { expect, test } from 'vite-plus/test';
import { linearScale, timeScale } from '../../charts/scale.js';

test('a linear scale maps the domain onto the range and back', () => {
  const scale = linearScale([0, 10], [100, 300]);
  expect(scale.position(0)).toBe(100);
  expect(scale.position(10)).toBe(300);
  expect(scale.position(2.5)).toBe(150);
  expect(scale.value(150)).toBe(2.5);
  // Outside the domain the line goes on.
  expect(scale.position(-5)).toBe(0);
});

test('a vertical axis runs the range backwards', () => {
  const scale = linearScale([-1, 1], [200, 0]);
  expect(scale.position(-1)).toBe(200);
  expect(scale.position(0)).toBe(100);
  expect(scale.position(1)).toBe(0);
  expect(scale.value(50)).toBe(0.5);
});

test('a domain of one value sits in the middle of the range', () => {
  const scale = linearScale([4, 4], [0, 50]);
  expect(scale.position(4)).toBe(25);
  expect(scale.position(9)).toBe(25);
  expect(linearScale([0, 8], [20, 20]).value(20)).toBe(0);
});

test('a linear scale ticks on nice numbers and a time scale on the clock', () => {
  expect(linearScale([0, 100], [0, 1]).ticks(4)).toEqual([0, 20, 40, 60, 80, 100]);
  const from = Date.parse('2026-05-01T12:00:00Z');
  const scale = timeScale([from, from + 900_000], [0, 300], 'UTC');
  // Fifteen minutes in three parts: every five minutes.
  expect(scale.ticks(3)).toEqual([from, from + 300_000, from + 600_000, from + 900_000]);
  expect(scale.position(from + 450_000)).toBe(150);
});
