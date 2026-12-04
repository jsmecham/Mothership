// Each popover is given the button that opens it.
for (const button of document.querySelectorAll('[popovertarget]')) {
  const popover = /** @type {import('../../elements/anchored-popover.js').AnchoredPopover} */ (
    document.getElementById(button.getAttribute('popovertarget') ?? '')
  );
  popover.anchor = /** @type {HTMLElement} */ (button);
}
