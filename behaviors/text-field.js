/**
 * Let a field's clear button empty it: a press of the button with the class
 * `clear` in a field empties the field's input, tells the page so with an
 * `input` event, and puts the caret back in it.
 *
 * @param {Document} [target]
 */
export function enhanceTextFields(target = document) {
  target.addEventListener('click', (event) => {
    const clear = event.target instanceof Element && event.target.closest('.field > .clear');
    if (!clear) {
      return;
    }
    const input = clear.parentElement?.querySelector(':scope > input, :scope > textarea');
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) {
      return;
    }
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  });
}
