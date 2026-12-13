import { expect, test } from 'vite-plus/test';
import {
  entryIndex,
  offsetAt,
  pointsInView,
  revealed,
  track,
  travel,
  viewAt,
  viewEnds,
  viewFrom,
} from '../../charts/view.js';

/** @import { Domain } from '../../charts/series.js' */

/** A view ten wide, an extent a hundred wide, and the same running backwards. */
const view = /** @type {Domain} */ ([40, 50]);
const extent = /** @type {Domain} */ ([0, 100]);
const backwards = /** @type {Domain} */ ([50, 40]);

/** @param {ReadonlyArray<number>} xs */
const points = (xs) => xs.map((x) => ({ x, y: x * 2 }));

test('a view keeps its width wherever its first end is put', () => {
  expect(viewFrom(view, 0)).toEqual([0, 10]);
  expect(viewFrom(backwards, 100)).toEqual([100, 90]);
});

test('a view travels between the ends of its extent, whichever way round the extent is given', () => {
  expect(travel(view, extent)).toEqual({ start: 0, end: 90 });
  expect(travel(view, [100, 0])).toEqual({ start: 0, end: 90 });
});

test('a view that runs backwards starts at the high end', () => {
  expect(travel(backwards, extent)).toEqual({ start: 100, end: 10 });
});

test('a view beyond its extent stays where it is: its travel reaches as far as it does', () => {
  expect(travel([95, 105], extent)).toEqual({ start: 0, end: 95 });
  expect(travel([-20, -10], extent)).toEqual({ start: -20, end: 90 });
  // A view wider than its extent has nowhere to go.
  expect(travel([-10, 110], extent)).toEqual({ start: -10, end: -10 });
});

test('a view is at an end where it reaches the end of its extent, or beyond it', () => {
  expect(viewEnds(view, extent)).toEqual({ atStart: false, atEnd: false });
  expect(viewEnds([0, 10], extent)).toEqual({ atStart: true, atEnd: false });
  expect(viewEnds([90, 100], extent)).toEqual({ atStart: false, atEnd: true });
  expect(viewEnds([95, 105], extent)).toEqual({ atStart: false, atEnd: true });
  expect(viewEnds([-10, 110], extent)).toEqual({ atStart: true, atEnd: true });
});

test('a view that runs backwards ends at the low end', () => {
  expect(viewEnds([100, 90], extent)).toEqual({ atStart: true, atEnd: false });
  expect(viewEnds([10, 0], extent)).toEqual({ atStart: false, atEnd: true });
});

test('a scroller moves a pixel for each pixel the picture does', () => {
  const along = travel(view, extent);
  // Ten units are 200 pixels wide: 20 pixels a unit.
  const on = track(view, along, 200, 1_000_000);
  expect(on).toEqual({ origin: 0, scale: 20 });
  expect(offsetAt(on, 40)).toBe(800);
  expect(offsetAt(on, along.end)).toBe(1800);
});

test('a scroller moves the other way for a view that runs backwards', () => {
  const along = travel(backwards, extent);
  const on = track(backwards, along, 200, 1_000_000);
  expect(on).toEqual({ origin: 100, scale: -20 });
  // The view from 50 back to 40 is as far from the left as 50 is from 100.
  expect(offsetAt(on, 50)).toBe(1000);
  expect(offsetAt(on, along.end)).toBe(1800);
});

test('a scroller is never longer than its limit, and then moves less than the picture', () => {
  const along = travel(view, extent);
  const on = track(view, along, 200, 900);
  expect(on).toEqual({ origin: 0, scale: 10 });
  expect(offsetAt(on, along.end)).toBe(900);
});

test('the view is where the scroller stands for, and comes back from it', () => {
  const along = travel(view, extent);
  const on = track(view, along, 200, 1_000_000);
  expect(viewAt(view, along, on, 800, 1800)).toEqual([40, 50]);
  expect(viewAt(view, along, on, 810, 1800)).toEqual([40.5, 50.5]);
  const moved = travel(backwards, extent);
  const other = track(backwards, moved, 200, 1_000_000);
  expect(viewAt(backwards, moved, other, 1000, 1800)).toEqual([50, 40]);
});

test('a scroller at an end, or drawn beyond it, is the view at that end exactly', () => {
  const along = travel(view, extent);
  const on = track(view, along, 200, 1_000_000);
  expect(viewAt(view, along, on, 1799.6, 1800)).toEqual([90, 100]);
  expect(viewAt(view, along, on, 1840, 1800)).toEqual([90, 100]);
  expect(viewAt(view, along, on, 0.4, 1800)).toEqual([0, 10]);
  expect(viewAt(view, along, on, -30, 1800)).toEqual([0, 10]);
});

test('an extent that moved since the track was made holds the view inside it as it is', () => {
  const on = track(view, travel(view, extent), 200, 1_000_000);
  // The extent has moved on by five: its start is beyond the track's origin.
  const along = travel(view, [5, 105]);
  expect(viewAt(view, along, on, 0, 1800)).toEqual([5, 15]);
  expect(viewAt(view, along, on, 60, 1800)).toEqual([5, 15]);
  expect(viewAt(view, along, on, 200, 1800)).toEqual([10, 20]);
  // The scroller's end is the extent's end as it is.
  expect(viewAt(view, along, on, 1800, 1800)).toEqual([95, 105]);
});

test('a value outside the view is shown by the least move, and one inside by none', () => {
  const along = travel(view, extent);
  expect(revealed(view, along, 45)).toEqual([40, 50]);
  expect(revealed(view, along, 30)).toEqual([30, 40]);
  expect(revealed(view, along, 62)).toEqual([52, 62]);
  const moved = travel(backwards, extent);
  expect(revealed(backwards, moved, 62)).toEqual([62, 52]);
  expect(revealed(backwards, moved, 30)).toEqual([40, 30]);
});

test('a value outside the extent takes the view to the end of its travel', () => {
  const along = travel(view, extent);
  expect(revealed(view, along, 140)).toEqual([90, 100]);
  expect(revealed(view, along, -40)).toEqual([0, 10]);
});

test('the first and the last position take the view to its start and its end, where they are seen from there', () => {
  const along = travel(view, extent);
  expect(revealed(view, along, 96, 1)).toEqual([90, 100]);
  expect(revealed(view, along, 3, -1)).toEqual([0, 10]);
  // The last position is not seen from the end: the least move that shows it.
  expect(revealed(view, along, 70, 1)).toEqual([60, 70]);
  expect(revealed(view, along, 20, -1)).toEqual([20, 30]);
});

test("a crosshair first goes to the value in view nearest the view's end", () => {
  const values = [0, 10, 20, 30, 40, 50, 60];
  expect(entryIndex(values, [15, 45])).toBe(4);
  expect(entryIndex(values, [15, 48])).toBe(4);
  expect(entryIndex(values, [15, 40])).toBe(4);
  // The view's end is its second, whichever way the axis runs.
  expect(entryIndex(values.toReversed(), [45, 15])).toBe(4);
  expect(entryIndex(values.toReversed(), [48, 12])).toBe(4);
});

test('with no value in view a crosshair first goes to the nearest to its end', () => {
  const values = [0, 10, 20, 30];
  expect(entryIndex(values, [12, 18])).toBe(2);
  expect(entryIndex(values, [100, 200])).toBe(3);
  expect(entryIndex(values, [-200, -100])).toBe(0);
  expect(entryIndex([], [0, 1])).toBe(-1);
});

test('a line through a view keeps the points inside it and two more on either side', () => {
  const all = points([0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
  expect(pointsInView(all, [38, 52])).toEqual(points([20, 30, 40, 50, 60, 70]));
  expect(pointsInView(all, [40, 50])).toEqual(points([20, 30, 40, 50, 60, 70]));
  expect(pointsInView(all, [41, 49], 1)).toEqual(points([40, 50]));
  // A view between two points still has the line that crosses it.
  expect(pointsInView(all, [41, 49], 0)).toEqual([]);
});

test('points that descend are found the same way', () => {
  const all = points([90, 80, 70, 60, 50, 40, 30, 20, 10, 0]);
  expect(pointsInView(all, [52, 38])).toEqual(points([70, 60, 50, 40, 30, 20]));
  expect(pointsInView(all, [38, 52], 0)).toEqual(points([50, 40]));
});

test('points that would all be kept are returned as they are', () => {
  const all = points([0, 10, 20, 30]);
  expect(pointsInView(all, [5, 25])).toBe(all);
  expect(pointsInView(all, [-100, 100], 0)).toBe(all);
  const none = points([]);
  expect(pointsInView(none, [0, 1])).toBe(none);
});

test('a view beyond the points keeps the nearest of them', () => {
  const all = points([0, 10, 20, 30, 40, 50]);
  expect(pointsInView(all, [200, 300])).toEqual(points([40, 50]));
  expect(pointsInView(all, [-300, -200])).toEqual(points([0, 10]));
});
