import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import {
  PRESETS,
  springCurve,
  springDeclarations,
  springParameters,
  springPosition,
} from './print-springs.js';

describe('springParameters', () => {
  it("matches the example in Apple's documentation of Spring", () => {
    // Spring(duration: 0.5, bounce: 0.3) reports (mass 1.0, stiffness 157.9, damping 17.6).
    const { stiffness, damping } = springParameters(0.5, 0.3);
    expect(stiffness).toBeCloseTo(157.9, 1);
    expect(damping).toBeCloseTo(17.6, 1);
  });
});

describe('springPosition', () => {
  it('starts at rest and ends at its target', () => {
    for (const { duration, bounce } of Object.values(PRESETS)) {
      expect(springPosition(duration, bounce, 0)).toBeCloseTo(0, 6);
      expect(springPosition(duration, bounce, 5)).toBeCloseTo(1, 6);
    }
  });
});

/** The furthest a preset's curve reaches. */
const peak = (/** @type {keyof typeof PRESETS} */ name) =>
  Math.max(...springCurve(PRESETS[name].duration, PRESETS[name].bounce).stops);

describe('springCurve', () => {
  it('never overshoots without bounce, and overshoots more the bouncier it is', () => {
    expect(peak('smooth')).toBe(1);
    expect(peak('snappy')).toBeGreaterThan(1);
    expect(peak('bouncy')).toBeGreaterThan(peak('snappy'));
  });

  it('begins at 0, ends at 1, and runs until the spring has settled', () => {
    for (const { duration, bounce } of Object.values(PRESETS)) {
      const { milliseconds, stops } = springCurve(duration, bounce);
      expect(stops[0]).toBe(0);
      expect(stops.at(-1)).toBe(1);
      expect(Math.abs(1 - /** @type {number} */ (stops.at(-2)))).toBeLessThan(0.01);
      expect(milliseconds).toBeGreaterThanOrEqual(duration * 1000);
    }
  });
});

describe('the spring tokens', () => {
  it('are the values the presets derive', () => {
    // The formatter lays a long curve out over many lines; compare without them.
    const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8')
      .replaceAll(/\s+/g, ' ')
      .replaceAll('( ', '(')
      .replaceAll(' )', ')');
    for (const name of /** @type {(keyof typeof PRESETS)[]} */ (Object.keys(PRESETS))) {
      for (const declaration of springDeclarations(name)) {
        expect(tokens).toContain(declaration);
      }
    }
  });
});
