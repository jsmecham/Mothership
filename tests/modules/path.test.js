import { expect, test } from 'vite-plus/test';
import { areaPath, coordinate, shapePath, smoothPath } from '../../charts/path.js';
import { linearScale } from '../../charts/scale.js';

// x: 0..4 onto 0..40; y: 0..10 onto 100..0.
const x = linearScale([0, 4], [0, 40]).position;
const y = linearScale([0, 10], [100, 0]).position;
const points = [
  { x: 0, y: 0 },
  { x: 1, y: 5 },
  { x: 2, y: 2.5 },
  { x: 4, y: 10 },
];

test('a coordinate is a tenth of a unit and never a negative zero', () => {
  expect(coordinate(12.349)).toBe('12.3');
  expect(coordinate(12.35)).toBe('12.4');
  expect(coordinate(7)).toBe('7');
  expect(coordinate(-0.01)).toBe('0');
});

test('a line goes straight from point to point', () => {
  expect(shapePath('line', points, x, y)).toBe('M0,100L10,50L20,75L40,0');
  expect(shapePath('line', [], x, y)).toBe('');
  expect(shapePath('line', [{ x: 1, y: 5 }], x, y)).toBe('M10,50');
});

test('a step holds each value until the next position', () => {
  expect(shapePath('step', points, x, y)).toBe('M0,100H10V50H20V75H40V0');
});

test('a gap lifts the pen', () => {
  const gapped = [
    { x: 0, y: 0 },
    { x: 1, y: 5 },
    { x: 2, y: Number.NaN },
    { x: 3, y: 5 },
    { x: 4, y: 10 },
  ];
  expect(shapePath('line', gapped, x, y)).toBe('M0,100L10,50M30,50L40,0');
  expect(shapePath('step', gapped, x, y)).toBe('M0,100H10V50M30,50H40V0');
  // A value that is null, as JSON writes a missing one, is a gap as one that is not finite is.
  const missing = gapped.map((point) => (Number.isNaN(point.y) ? { x: point.x, y: null } : point));
  expect(shapePath('line', missing, x, y)).toBe('M0,100L10,50M30,50L40,0');
  expect(smoothPath(missing, x, y)).toBe(smoothPath(gapped, x, y));
  expect(areaPath(missing, x, y, 0)).toBe(areaPath(gapped, x, y, 0));
});

test('gaps at the ends draw nothing, and a line of gaps alone is no line', () => {
  const ended = [{ x: 0, y: null }, ...points.slice(1, 3), { x: 4, y: null }];
  expect(shapePath('line', ended, x, y)).toBe('M10,50L20,75');
  expect(shapePath('step', ended, x, y)).toBe('M10,50H20V75');
  expect(smoothPath(ended, x, y)).toBe(smoothPath(points.slice(1, 3), x, y));
  expect(areaPath(ended, x, y, 0)).toBe('M10,50L20,75V100H10Z');
  const none = [
    { x: 0, y: null },
    { x: 1, y: Number.NaN },
  ];
  for (const shape of /** @type {const} */ (['line', 'step', 'smooth'])) {
    expect(shapePath(shape, none, x, y)).toBe('');
  }
  expect(areaPath(none, x, y, 0)).toBe('');
});

test('a value alone between two gaps is a dash across it', () => {
  const alone = [
    { x: 0, y: 0 },
    { x: 1, y: null },
    { x: 2, y: 2.5 },
    { x: 3, y: null },
    { x: 4, y: 10 },
  ];
  // The first and the middle value each end at a gap; the last is the line's end, where its marker is.
  expect(shapePath('line', alone, x, y)).toBe('M0,100m-1,0h2M20,75m-1,0h2M40,0');
  expect(shapePath('step', alone, x, y)).toBe('M0,100m-1,0h2M20,75m-1,0h2M40,0');
  expect(smoothPath(alone, x, y)).toBe('M0,100m-1,0h2M20,75m-1,0h2M40,0');
  // A value alone has no region beneath it.
  expect(areaPath(alone, x, y, 0)).toBe('M0,100V100H0ZM20,75V100H20ZM40,0V100H40Z');
});

test('a path is continued from the point before the start', () => {
  expect(shapePath('line', points, x, y, 3)).toBe('L40,0');
  expect(shapePath('step', points, x, y, 2)).toBe('H20V75H40V0');
  // The whole is the part drawn before and the continuation.
  expect(shapePath('line', points.slice(0, 2), x, y) + shapePath('line', points, x, y, 2)).toBe(
    shapePath('line', points, x, y),
  );
  // After a gap the continuation starts anew.
  const gapped = [{ x: 0, y: Number.NaN }, ...points.slice(1)];
  expect(shapePath('line', gapped, x, y, 1)).toBe('M10,50L20,75L40,0');
  expect(shapePath('line', points, x, y, 4)).toBe('');
  // A gap appended after one value alone gives it its dash, and one after a line gives nothing.
  const broken = [{ x: 0, y: null }, { x: 1, y: 5 }, { x: 2, y: null }, ...points.slice(3)];
  for (const cut of [1, 2, 3, 4]) {
    expect(
      shapePath('line', broken.slice(0, cut), x, y) + shapePath('line', broken, x, y, cut),
    ).toBe(shapePath('line', broken, x, y));
  }
  expect(shapePath('line', broken, x, y, 2)).toBe('m-1,0h2M40,0');
  expect(shapePath('line', [...points, { x: 5, y: null }], x, y, 4)).toBe('');
});

test('an area closes each run of points down to the baseline', () => {
  expect(areaPath(points, x, y, 0)).toBe('M0,100L10,50L20,75L40,0V100H0Z');
  expect(areaPath(points.slice(0, 2), x, y, 5, 'step')).toBe('M0,100H10V50V50H0Z');
  const gapped = [
    { x: 0, y: 5 },
    { x: 1, y: 10 },
    { x: 2, y: Number.NaN },
    { x: 4, y: 5 },
  ];
  expect(areaPath(gapped, x, y, 0)).toBe('M0,50L10,0V100H0ZM40,50V100H40Z');
  expect(areaPath([], x, y, 0)).toBe('');
});

/** The curve's points: each segment's end, then its two control points. */
/** @param {string} d */
function segments(d) {
  return [...d.matchAll(/C([^C]+)/g)].map((match) => {
    const numbers = (match[1] ?? '').split(/[ ,]/).map(Number);
    return { controls: [numbers.slice(0, 2), numbers.slice(2, 4)], to: numbers.slice(4, 6) };
  });
}

test('a smooth curve passes through every point', () => {
  const d = smoothPath(points, x, y);
  expect(d.startsWith('M0,100C')).toBe(true);
  expect(segments(d).map((segment) => segment.to)).toEqual([
    [10, 50],
    [20, 75],
    [40, 0],
  ]);
  expect(smoothPath([{ x: 1, y: 5 }], x, y)).toBe('M10,50');
  expect(smoothPath([], x, y)).toBe('');
  // Two points are joined straight.
  expect(smoothPath(points.slice(0, 2), x, y)).toBe('M0,100C3.3,83.3,6.7,66.7,10,50');
});

test('a smooth curve never passes beyond the two values either side of it', () => {
  // A rise, a level, a spike and a fall: the curve holds the level flat and turns at the spike.
  const jagged = [
    { x: 0, y: 1 },
    { x: 0.5, y: 6 },
    { x: 1, y: 6 },
    { x: 1.5, y: 9.5 },
    { x: 2, y: 2 },
    { x: 4, y: 1 },
  ];
  const drawn = segments(smoothPath(jagged, x, y));
  const at = jagged.map((point) => /** @type {const} */ ([x(point.x), y(point.y)]));
  drawn.forEach((segment, index) => {
    const from = at[index];
    const to = at[index + 1];
    if (!from || !to) {
      throw new Error('a segment without its points');
    }
    for (const [cx, cy] of segment.controls) {
      expect(cx).toBeGreaterThanOrEqual(Math.min(from[0], to[0]) - 0.05);
      expect(cx).toBeLessThanOrEqual(Math.max(from[0], to[0]) + 0.05);
      expect(cy).toBeGreaterThanOrEqual(Math.min(from[1], to[1]) - 0.05);
      expect(cy).toBeLessThanOrEqual(Math.max(from[1], to[1]) + 0.05);
    }
  });
  // The level between the two sixes is drawn level.
  expect(drawn[1]?.controls.map(([, cy]) => cy)).toEqual([40, 40]);
});

test('a smooth curve lifts the pen at a gap, and an axis that runs backwards draws the same curve', () => {
  const gapped = [
    { x: 0, y: 0 },
    { x: 1, y: 5 },
    { x: 2, y: Number.NaN },
    { x: 3, y: 5 },
    { x: 4, y: 10 },
  ];
  expect(smoothPath(gapped, x, y).match(/M/g)).toHaveLength(2);
  const backwards = linearScale([4, 0], [0, 40]).position;
  const forwards = segments(smoothPath(points, x, y)).map((segment) => segment.to);
  const reversed = segments(smoothPath(points, backwards, y)).map((segment) => segment.to);
  expect(reversed.map(([px, py]) => [40 - (px ?? 0), py])).toEqual(forwards);
});

test('a path of each shape, and the area under a curve', () => {
  expect(shapePath('smooth', points, x, y)).toBe(smoothPath(points, x, y));
  expect(areaPath(points, x, y, 0, 'smooth')).toBe(`${smoothPath(points, x, y)}V100H0Z`);
});
