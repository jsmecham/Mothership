// Nearest-point lookup: which of a series' positions a pointer or a crosshair
// is at.

/**
 * The index of the value nearest to `target` among `values`, which ascend or
 * descend; where two are equally near, the lower of the two values, and -1
 * where there is none.
 *
 * @param {ReadonlyArray<number>} values
 * @param {number} target
 * @returns {number}
 */
export function nearestIndex(values, target) {
  if (values.length === 0) {
    return -1;
  }
  if ((values[0] ?? 0) > (values.at(-1) ?? 0)) {
    // Descending: the same search on the values turned round.
    const turned = nearestIndex(values.toReversed(), target);
    return values.length - 1 - turned;
  }
  let low = 0;
  let high = values.length - 1;
  // The first index whose value is at or above the target.
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((values[middle] ?? Number.POSITIVE_INFINITY) < target) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  const before = values[low - 1];
  const at = values[low];
  if (before === undefined || at === undefined) {
    return low;
  }
  return target - before <= at - target ? low - 1 : low;
}
