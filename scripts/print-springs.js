#!/usr/bin/env node
import { pathToFileURL } from 'node:url';

/**
 * SwiftUI's spring presets, as Apple documents them: each has a perceptual
 * duration of half a second and differs only in bounce.
 */
export const PRESETS = {
  smooth: { duration: 0.5, bounce: 0 },
  snappy: { duration: 0.5, bounce: 0.15 },
  bouncy: { duration: 0.5, bounce: 0.3 },
};

/** A spring has settled once it stays this close to its resting value. */
const SETTLED = 0.001;
/** Stops are this far apart, which keeps every curve smooth to the eye. */
const STEP = 0.02;

/**
 * Convert a spring's duration and bounce to the stiffness and damping of a
 * unit mass, as SwiftUI's `Spring` does.
 *
 * @param {number} duration
 * @param {number} bounce
 */
export function springParameters(duration, bounce) {
  const frequency = (2 * Math.PI) / duration;
  return { stiffness: frequency ** 2, damping: 2 * (1 - bounce) * frequency };
}

/**
 * The position of a spring released from 0 toward 1, `time` seconds on.
 *
 * @param {number} duration
 * @param {number} bounce
 * @param {number} time
 */
export function springPosition(duration, bounce, time) {
  const frequency = (2 * Math.PI) / duration;
  const ratio = 1 - bounce;
  if (ratio >= 1) {
    return 1 - Math.exp(-frequency * time) * (1 + frequency * time);
  }

  const damped = frequency * Math.sqrt(1 - ratio ** 2);
  const decay = Math.exp(-ratio * frequency * time);
  return (
    1 - decay * (Math.cos(damped * time) + ((ratio * frequency) / damped) * Math.sin(damped * time))
  );
}

/**
 * Sample a spring into evenly spaced stops for CSS `linear()`, running until
 * the spring has settled.
 *
 * @param {number} duration
 * @param {number} bounce
 * @returns {{ milliseconds: number, stops: number[] }}
 */
export function springCurve(duration, bounce) {
  let settle = STEP;
  for (let time = STEP; time < 10; time += STEP) {
    if (Math.abs(1 - springPosition(duration, bounce, time)) > SETTLED) {
      settle = time + STEP;
    }
  }

  const count = Math.round(settle / STEP);
  const stops = Array.from({ length: count + 1 }, (_, index) => {
    if (index === count) {
      return 1;
    }
    return Math.round(springPosition(duration, bounce, index * STEP) * 1000) / 1000;
  });
  return { milliseconds: Math.round(settle * 1000), stops };
}

/**
 * The custom properties that carry a preset: its curve and how long it runs.
 *
 * @param {keyof typeof PRESETS} name
 * @returns {string[]}
 */
export function springDeclarations(name) {
  const { duration, bounce } = PRESETS[name];
  const { milliseconds, stops } = springCurve(duration, bounce);
  return [
    `--spring-${name}: linear(${stops.join(', ')});`,
    `--spring-${name}-duration: ${milliseconds}ms;`,
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--help')) {
    console.log('Usage: print-springs.js\nPrint the spring tokens derived from each preset.');
  } else {
    for (const name of /** @type {(keyof typeof PRESETS)[]} */ (Object.keys(PRESETS))) {
      console.log(springDeclarations(name).join('\n'));
    }
  }
}
