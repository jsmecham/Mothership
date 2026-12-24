const SHOWN = 'mothership-sidebar-shown';

/**
 * Read what was last chosen, or nothing where storage is unavailable.
 *
 * @param {Window} target
 */
function recall(target) {
  try {
    return target.localStorage.getItem(SHOWN);
  } catch {
    return null;
  }
}

/**
 * @param {Window} target
 * @param {boolean} shown
 */
function note(target, shown) {
  try {
    target.localStorage.setItem(SHOWN, String(shown));
  } catch {
    // The choice then lasts as long as the page.
  }
}

/**
 * Let a wide window keep its sidebar in view or put it away. A button with the
 * class `sidebar-toggle` and `aria-expanded` says which, and the stylesheet does
 * the rest: put away, the sidebar is the popover it is in a narrow window, and a
 * tab bar on the same page takes its place. The choice is remembered from page
 * to page. In a narrow window, and without this, the button brings the sidebar
 * in as a popover.
 *
 * @param {Window} [target]
 */
export function enhanceSidebars(target = window) {
  const { document } = target;
  const wide = target.matchMedia('(min-width: 48em)');

  const show = (/** @type {boolean} */ shown) => {
    for (const button of document.querySelectorAll('.sidebar-toggle[aria-expanded]')) {
      button.setAttribute('aria-expanded', String(shown));
    }
  };

  // What was chosen on the page before holds on this one, from its first showing.
  const restore = () => {
    const chosen = recall(target);
    if (chosen !== null) {
      show(chosen === 'true');
    }
  };
  restore();
  document.addEventListener('DOMContentLoaded', restore);
  target.addEventListener('pagereveal', restore);
  // And on a page a navigation stack sets in the document.
  document.addEventListener('arrive', restore);

  document.addEventListener('click', (event) => {
    const button = /** @type {Element} */ (event.target).closest?.(
      '.sidebar-toggle[aria-expanded]',
    );
    if (!button || !wide.matches || event.defaultPrevented) {
      return;
    }
    // The button's own work, opening the popover, is for a narrow window.
    event.preventDefault();
    const shown = button.getAttribute('aria-expanded') !== 'true';
    for (const sidebar of document.querySelectorAll('.sidebar:popover-open')) {
      /** @type {HTMLElement} */ (sidebar).hidePopover();
    }
    show(shown);
    note(target, shown);
  });
}
