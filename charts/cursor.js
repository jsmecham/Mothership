// The keys that move a chart's crosshair among its positions.

/**
 * Where a key moves the cursor among `count` positions, counted from zero: the
 * arrows by one (right and up onward, left and down back), Page Up and Page
 * Down by a tenth of them, Home and End to the first and the last, and Escape
 * away, which is null. The first move of a cursor that is away goes to the last
 * position. A key that moves nothing, or no position to move among, is
 * undefined.
 *
 * @param {string} key
 * @param {number | null} cursor
 * @param {number} count
 * @returns {number | null | undefined}
 */
export function moveCursor(key, cursor, count) {
  if (count < 1) {
    return undefined;
  }
  const last = count - 1;
  const page = Math.max(1, Math.round(count / 10));
  /** @param {number} delta */
  const by = (delta) => (cursor === null ? last : Math.min(last, Math.max(0, cursor + delta)));
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return by(1);
    case 'ArrowLeft':
    case 'ArrowDown':
      return by(-1);
    case 'PageUp':
      return by(page);
    case 'PageDown':
      return by(-page);
    case 'Home':
      return 0;
    case 'End':
      return last;
    case 'Escape':
      return null;
    default:
      return undefined;
  }
}
