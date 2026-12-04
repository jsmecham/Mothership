// Where the labels on a plot go: each has places it would like to be, in its
// order of preference, and takes the first that is free of the labels and marks
// placed before it.

/**
 * A rectangle: its top left corner and its size.
 *
 * @typedef {object} Box
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * The area two boxes share; zero where they only touch.
 *
 * @param {Box} a
 * @param {Box} b
 */
export function overlap(a, b) {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return across > 0 && down > 0 ? across * down : 0;
}

/**
 * The box moved, as little as it takes, inside the bounds; one larger than
 * them starts with them.
 *
 * @param {Box} box
 * @param {Box} bounds
 * @returns {Box}
 */
export function within(box, bounds) {
  const x = Math.max(bounds.x, Math.min(box.x, bounds.x + bounds.width - box.width));
  const y = Math.max(bounds.y, Math.min(box.y, bounds.y + bounds.height - box.height));
  return { x, y, width: box.width, height: box.height };
}

/** How many of its own heights a label is moved up or down, at most, to find a free place. */
const SHIFTS = 4;

/**
 * The place a label takes: the first of its candidates, each moved inside the
 * bounds, that shares no area with the boxes already taken; failing those, the
 * first of the candidates moved up or down by one to four of its heights that
 * is free, nearer moves first; and failing all, the place that shares the
 * least. With no candidate there is no place.
 *
 * @param {Box} bounds
 * @param {ReadonlyArray<Box>} taken
 * @param {ReadonlyArray<Box>} candidates
 * @returns {Box | null}
 */
export function place(bounds, taken, candidates) {
  /** @type {Box | null} */
  let best = null;
  let least = Number.POSITIVE_INFINITY;
  /** @param {Box} candidate */
  const tried = (candidate) => {
    const box = within(candidate, bounds);
    let shared = 0;
    for (const other of taken) {
      shared += overlap(box, other);
    }
    if (shared < least) {
      least = shared;
      best = box;
    }
    return shared === 0;
  };
  for (const candidate of candidates) {
    if (tried(candidate)) {
      return best;
    }
  }
  for (let step = 1; step <= SHIFTS; step += 1) {
    for (const candidate of candidates) {
      for (const direction of [-1, 1]) {
        if (tried({ ...candidate, y: candidate.y + direction * step * candidate.height })) {
          return best;
        }
      }
    }
  }
  return best;
}
