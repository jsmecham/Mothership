import { expect, test } from 'vite-plus/test';
import { MARKER_SHAPES, markerPath, markerShape } from '../../charts/marker.js';

test('each of the first six series has a shape of its own, and then they repeat', () => {
  expect([1, 2, 3, 4, 5, 6].map(markerShape)).toEqual([...MARKER_SHAPES]);
  expect(new Set(MARKER_SHAPES).size).toBe(6);
  expect(markerShape(7)).toBe('circle');
  expect(markerShape(0)).toBe('circle');
});

test('a shape fits a square of its size around its centre', () => {
  // Size 8 around (10, 20): from 6 to 14 across and from 16 to 24 down.
  expect(markerPath('circle', 10, 20, 8)).toBe('M6,20A4,4,0,1,0,14,20A4,4,0,1,0,6,20Z');
  expect(markerPath('square', 10, 20, 8)).toBe('M6,16L14,16L14,24L6,24Z');
  expect(markerPath('diamond', 10, 20, 8)).toBe('M10,16L14,20L10,24L6,20Z');
  expect(markerPath('triangle', 10, 20, 8)).toBe('M10,16L14,24L6,24Z');
  expect(markerPath('triangle-down', 10, 20, 8)).toBe('M6,16L14,16L10,24Z');
  // Size 12 around the origin: arms 4 wide (from -2 to 2) reaching 6 each way.
  expect(markerPath('plus', 0, 0, 12)).toBe(
    'M-2,-6L2,-6L2,-2L6,-2L6,2L2,2L2,6L-2,6L-2,2L-6,2L-6,-2L-2,-2Z',
  );
});
