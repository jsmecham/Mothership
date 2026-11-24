/**
 * Let a link to a place on the same page travel there. A page that opens at such
 * a place is simply there: it has settled before its scrolling turns smooth.
 * Reduced motion keeps the jump.
 *
 * @param {Window} [target]
 */
export function enhanceScrolling(target = window) {
  target.addEventListener('pageshow', () => {
    target.requestAnimationFrame(() => {
      const still = target.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.document.documentElement.style.scrollBehavior = still ? '' : 'smooth';
    });
  });
}
