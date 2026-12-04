import { expect, test } from 'vite-plus/test';
import { overlap, place, within } from '../../charts/labels.js';

const bounds = { x: 0, y: 0, width: 100, height: 50 };
/**
 * @param {number} x
 * @param {number} y
 */
const box = (x, y, width = 20, height = 10) => ({ x, y, width, height });

test('two boxes share the area they both cover, and none where they only touch', () => {
  // 10..20 across and 5..10 down: 10 × 5.
  expect(overlap(box(0, 0), box(10, 5))).toBe(50);
  expect(overlap(box(0, 0), box(20, 0))).toBe(0);
  expect(overlap(box(0, 0), box(0, 10))).toBe(0);
  expect(overlap(box(0, 0), box(50, 30))).toBe(0);
  expect(overlap(box(0, 0, 100, 50), box(40, 20))).toBe(200);
});

test('a box is moved inside the bounds by as little as it takes', () => {
  expect(within(box(90, 45), bounds)).toEqual(box(80, 40));
  expect(within(box(-5, -5), bounds)).toEqual(box(0, 0));
  expect(within(box(30, 20), bounds)).toEqual(box(30, 20));
  // Wider than the bounds: it starts where they start.
  expect(within(box(40, 0, 150), bounds)).toEqual(box(0, 0, 150));
});

test('a label takes the first of its places that is free', () => {
  expect(place(bounds, [], [box(10, 10), box(50, 10)])).toEqual(box(10, 10));
  expect(place(bounds, [box(0, 5)], [box(10, 10), box(50, 10)])).toEqual(box(50, 10));
  expect(place(bounds, [], [])).toBeNull();
});

test('a place is judged where it lands inside the bounds', () => {
  // The first candidate would hang over the right edge; moved in, it meets the taken box.
  expect(place(bounds, [box(75, 0)], [box(95, 0), box(40, 0)])).toEqual(box(40, 0));
  expect(place(bounds, [], [box(95, 45)])).toEqual(box(80, 40));
});

test('with every place taken the label moves up or down, the nearer first', () => {
  // The one candidate is covered; a height up is free.
  expect(place(bounds, [box(10, 20)], [box(10, 20)])).toEqual(box(10, 10));
  // Up is taken as well: a height down.
  expect(place(bounds, [box(10, 20), box(10, 10)], [box(10, 20)])).toEqual(box(10, 30));
  // Up and down one are taken: two up.
  expect(place(bounds, [box(10, 10, 20, 30)], [box(10, 20)])).toEqual(box(10, 0));
});

test('with no free place at all it takes the one that shares the least', () => {
  // The bounds hold one row, and the taken box covers 0..30 of it: the place at 5 shares
  // 25 × 10 with it and the place at 25 only 5 × 10.
  const row = { x: 0, y: 0, width: 100, height: 10 };
  expect(place(row, [box(0, 0, 30)], [box(5, 0), box(25, 0)])).toEqual(box(25, 0));
  // In 40 across, the place at 25 lands at 20 and shares 10 × 10; the place at 0 shares 20 × 10.
  const narrow = { x: 0, y: 0, width: 40, height: 10 };
  expect(place(narrow, [box(0, 0, 30)], [box(0, 0), box(25, 0)])).toEqual(box(20, 0));
});
