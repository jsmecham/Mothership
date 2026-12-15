/**
 * How long a pointer rests on a control before its tooltip shows, and how long
 * the tooltip stays once the pointer has left, in milliseconds: the platform's
 * own `interest-delay-start` and `interest-delay-end`.
 */
const SHOW_AFTER = 500;
const HIDE_AFTER = 250;

/**
 * The tooltip a control names as its description: the first hint popover
 * among the elements its `aria-describedby` names.
 *
 * @param {Element} control
 * @returns {HTMLElement | undefined}
 */
function tooltipOf(control) {
  const { ownerDocument } = control;
  for (const id of (control.getAttribute('aria-describedby') ?? '').split(/\s+/)) {
    const element = id ? ownerDocument.getElementById(id) : null;
    if (element?.matches('.tooltip[popover="hint"]')) {
      return element;
    }
  }
  return undefined;
}

/**
 * The control under `node` that names a tooltip, if any.
 *
 * @param {EventTarget | null} node
 * @returns {Element | undefined}
 */
function controlAt(node) {
  if (!(node instanceof Element)) {
    return undefined;
  }
  const control = node.closest('[aria-describedby]');
  return control && tooltipOf(control) ? control : undefined;
}

/**
 * Show a control's tooltip while a pointer rests on it or the keyboard has
 * moved to it. The tooltip is a `.tooltip` with `popover="hint"` that the
 * control names in its `aria-describedby`; it opens with the control as its
 * source, so CSS places it beside the control. It waits a moment for a pointer
 * and none for the keyboard, puts itself away a moment after the pointer
 * leaves, at once when the focus does, and never shows for a finger, a press or
 * a control that is turned off. Escape, or a press anywhere, puts it away, as
 * it does any hint popover. Without this, the tooltip is not seen, and it is
 * read out with its control all the same.
 *
 * @param {Window & typeof globalThis} [target]
 */
export function enhanceTooltips(target = window) {
  const { document } = target;
  /** @type {Element | undefined} */
  let shown;
  /** @type {number | undefined} */
  let timer;
  /** @type {Element | undefined} The control a pointer rests on, its tooltip yet to show. */
  let pending;

  const wait = () => {
    target.clearTimeout(timer);
    timer = undefined;
    pending = undefined;
  };

  const hide = () => {
    wait();
    const tooltip = shown && tooltipOf(shown);
    shown = undefined;
    if (tooltip?.matches(':popover-open')) {
      tooltip.hidePopover();
    }
  };

  /** @param {Element} control */
  const show = (control) => {
    wait();
    if (shown === control) {
      return;
    }
    hide();
    const tooltip = tooltipOf(control);
    if (!tooltip || control.matches(':disabled, [aria-disabled="true"]') || !control.isConnected) {
      return;
    }
    shown = control;
    tooltip.showPopover({ source: /** @type {HTMLElement} */ (control) });
  };

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch' || event.buttons !== 0) {
      return;
    }
    const control = controlAt(event.target);
    if (!control) {
      return;
    }
    if (control === pending) {
      return;
    }
    wait();
    if (control === shown) {
      return;
    }
    // Another control's tooltip already showing gives way at once.
    pending = control;
    timer = target.setTimeout(() => show(control), shown ? 0 : SHOW_AFTER);
  });

  document.addEventListener('pointerout', (event) => {
    const control = controlAt(event.target);
    if (!control || control.contains(/** @type {Node | null} */ (event.relatedTarget))) {
      return;
    }
    wait();
    if (control === shown && !control.matches(':focus-visible')) {
      timer = target.setTimeout(hide, HIDE_AFTER);
    }
  });

  document.addEventListener('focusin', (event) => {
    const control = controlAt(event.target);
    if (control?.matches(':focus-visible')) {
      show(control);
    }
  });

  document.addEventListener('focusout', (event) => {
    if (controlAt(event.target) === shown) {
      hide();
    }
  });

  document.addEventListener('pointerdown', hide);

  // The tooltip may be put away by the browser, as Escape does; it is then no
  // longer shown, so a pointer resting on its control may bring it back.
  document.addEventListener(
    'toggle',
    (event) => {
      const tooltip = event.target;
      if (
        tooltip instanceof target.HTMLElement &&
        tooltip.matches('.tooltip') &&
        event.newState === 'closed' &&
        shown &&
        tooltipOf(shown) === tooltip
      ) {
        shown = undefined;
      }
    },
    true,
  );
}
