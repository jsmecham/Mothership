import { expect, test } from 'vite-plus/test';
import { moveCursor } from '../../charts/cursor.js';

test('the arrows move by one position and stop at the ends', () => {
  expect(moveCursor('ArrowRight', 3, 10)).toBe(4);
  expect(moveCursor('ArrowUp', 3, 10)).toBe(4);
  expect(moveCursor('ArrowLeft', 3, 10)).toBe(2);
  expect(moveCursor('ArrowDown', 3, 10)).toBe(2);
  expect(moveCursor('ArrowRight', 9, 10)).toBe(9);
  expect(moveCursor('ArrowLeft', 0, 10)).toBe(0);
});

test('the page keys move by a tenth of the positions, and by one at least', () => {
  // A tenth of 48 is 4.8: five.
  expect(moveCursor('PageUp', 10, 48)).toBe(15);
  expect(moveCursor('PageDown', 10, 48)).toBe(5);
  expect(moveCursor('PageDown', 2, 48)).toBe(0);
  expect(moveCursor('PageUp', 1, 4)).toBe(2);
});

test('Home and End go to the first and the last, and Escape away', () => {
  expect(moveCursor('Home', 5, 10)).toBe(0);
  expect(moveCursor('End', 5, 10)).toBe(9);
  expect(moveCursor('Escape', 5, 10)).toBeNull();
});

test('a cursor that is away starts at the last position', () => {
  expect(moveCursor('ArrowRight', null, 10)).toBe(9);
  expect(moveCursor('ArrowLeft', null, 10)).toBe(9);
  expect(moveCursor('PageDown', null, 10)).toBe(9);
  expect(moveCursor('Home', null, 10)).toBe(0);
});

test('a cursor that is away starts at the entry it is given, held among the positions', () => {
  expect(moveCursor('ArrowRight', null, 10, 4)).toBe(4);
  expect(moveCursor('PageUp', null, 10, 4)).toBe(4);
  expect(moveCursor('ArrowLeft', null, 10, 40)).toBe(9);
  expect(moveCursor('ArrowLeft', null, 10, -1)).toBe(0);
  // Home and End are the ends whatever the entry, and a cursor that is there moves from where it is.
  expect(moveCursor('End', null, 10, 4)).toBe(9);
  expect(moveCursor('ArrowRight', 6, 10, 4)).toBe(7);
});

test('another key, or no position, moves nothing', () => {
  expect(moveCursor('a', 5, 10)).toBeUndefined();
  expect(moveCursor('Tab', null, 10)).toBeUndefined();
  expect(moveCursor('End', null, 0)).toBeUndefined();
});
