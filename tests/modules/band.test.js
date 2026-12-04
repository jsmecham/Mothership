import { expect, test } from 'vite-plus/test';
import { bandScale, slots } from '../../charts/band.js';

test('each category has a band of the range, a padding apart', () => {
  // Four bands across 100..300: steps of 50, bands 40 wide with 5 either side.
  const scale = bandScale(4, 100, 300, 0.2);
  expect(scale.step).toBe(50);
  expect(scale.width).toBe(40);
  expect(scale.centre(0)).toBe(125);
  expect(scale.centre(3)).toBe(275);
});

test('a position is in the band whose step holds it', () => {
  const scale = bandScale(4, 100, 300);
  expect(scale.index(100)).toBe(0);
  expect(scale.index(149.9)).toBe(0);
  expect(scale.index(150)).toBe(1);
  expect(scale.index(299)).toBe(3);
  // Beyond the range it is the first or the last.
  expect(scale.index(0)).toBe(0);
  expect(scale.index(999)).toBe(3);
});

test('bands that touch, and no band at all', () => {
  const touching = bandScale(2, 0, 10, 0);
  expect(touching.width).toBe(5);
  expect(touching.centre(1)).toBe(7.5);
  const none = bandScale(0, 0, 10);
  expect(none.count).toBe(0);
  expect(none.step).toBe(0);
  expect(none.index(5)).toBe(-1);
});

test('marks in one band sit side by side around its centre', () => {
  // One mark: in the middle, nine tenths of the band, or the widest allowed.
  expect(slots(1, 40, 100)).toEqual({ width: 36, offsets: [0] });
  expect(slots(1, 40, 24)).toEqual({ width: 24, offsets: [0] });
  // Two marks in 40: slots of 20, centred 10 either side, each 18 wide.
  expect(slots(2, 40, 100)).toEqual({ width: 18, offsets: [-10, 10] });
  // Three in 60: slots of 20.
  expect(slots(3, 60, 100)).toEqual({ width: 18, offsets: [-20, 0, 20] });
  // Two in a band of 400 with marks 48 wide at most: slots of 60, not of 200.
  expect(slots(2, 400, 48)).toEqual({ width: 48, offsets: [-30, 30] });
});
