import { describe, expect, it } from 'vite-plus/test';
import { nowShape, stillToCome } from '../../charts/present.js';
import { linearScale } from '../../charts/scale.js';

describe('the present moment', () => {
  it('is a line unless a tint is named', () => {
    expect(nowShape(null)).toBe('line');
    expect(nowShape('line')).toBe('line');
    expect(nowShape('bar')).toBe('line');
    expect(nowShape('tint')).toBe('tint');
  });

  it('leaves to come the plot from it to the domain’s end on an axis that runs forwards', () => {
    const x = linearScale([0, 100], [10, 210]);
    expect(stillToCome(25, [0, 100], x.position)).toEqual({ start: 60, end: 210 });
  });

  it('leaves to come the plot from it to the domain’s end on an axis that runs backwards', () => {
    // Seconds left: 300 at the left, 0 at the right, and time runs toward 0.
    const x = linearScale([300, 0], [0, 300]);
    expect(stillToCome(90, [300, 0], x.position)).toEqual({ start: 210, end: 300 });
  });

  it('leaves nothing to come at the domain’s end, and the whole plot at its start', () => {
    const x = linearScale([300, 0], [0, 300]);
    expect(stillToCome(0, [300, 0], x.position)).toEqual({ start: 300, end: 300 });
    expect(stillToCome(300, [300, 0], x.position)).toEqual({ start: 0, end: 300 });
  });

  it('is not drawn outside the domain', () => {
    const x = linearScale([0, 100], [0, 100]);
    expect(stillToCome(-1, [0, 100], x.position)).toBeNull();
    expect(stillToCome(101, [0, 100], x.position)).toBeNull();
    expect(stillToCome(Number.NaN, [0, 100], x.position)).toBeNull();
  });
});
