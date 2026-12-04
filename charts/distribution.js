// What a set of values is as a distribution: its bins, and the statistics a
// chart marks on it.

/**
 * @typedef {object} Bin
 * @property {number} from The bin holds the values from `from` up to, but not,
 *   `to`; the last bin holds `to` as well.
 * @property {number} to
 * @property {number} count
 */

/**
 * The finite values counted into `count` bins of equal width across
 * `from`..`to`. A value outside the span is counted in the first or the last
 * bin, so every value is somewhere.
 *
 * @param {ReadonlyArray<number>} values
 * @param {number} from
 * @param {number} to
 * @param {number} count
 * @returns {Array<Bin>}
 */
export function bins(values, from, to, count) {
  const parts = Math.max(1, Math.floor(count));
  if (!(to > from) || !Number.isFinite(to - from)) {
    return [];
  }
  const width = (to - from) / parts;
  const counts = Array.from({ length: parts }, () => 0);
  for (const value of values) {
    if (!Number.isFinite(value)) {
      continue;
    }
    const index = Math.min(parts - 1, Math.max(0, Math.floor((value - from) / width)));
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts.map((held, index) => ({
    // The ends are multiples of the width from the start, so two bins share one end exactly.
    from: from + index * width,
    to: index === parts - 1 ? to : from + (index + 1) * width,
    count: held,
  }));
}

/**
 * How many bins suit `count` values: its square root, and from 5 to 40.
 *
 * @param {number} count
 */
export function binCount(count) {
  return Math.min(40, Math.max(5, Math.ceil(Math.sqrt(Math.max(0, count)))));
}

/**
 * The value below which the fraction `p` of the finite values lie, between two
 * of them in proportion where `p` falls between (the common "linear"
 * definition: the median of 1, 2, 3, 4 is 2.5); NaN where there is none.
 *
 * @param {ReadonlyArray<number>} values
 * @param {number} p
 */
export function quantile(values, p) {
  const sorted = values.filter((value) => Number.isFinite(value)).toSorted((a, b) => a - b);
  if (sorted.length === 0) {
    return Number.NaN;
  }
  const at = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
  const below = Math.floor(at);
  const low = sorted[below] ?? Number.NaN;
  const high = sorted[Math.min(sorted.length - 1, below + 1)] ?? low;
  return low + (high - low) * (at - below);
}
