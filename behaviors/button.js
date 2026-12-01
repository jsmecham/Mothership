/**
 * Let a button that holds a state change it: a press of a button with
 * `aria-pressed` turns the state over. A listener of the page's own that calls
 * `preventDefault` on the click keeps the state as it is.
 *
 * @param {Document} [target]
 */
export function enhanceButtons(target = document) {
  target.addEventListener('click', (event) => {
    const pressed = event.target instanceof Element && event.target.closest('button[aria-pressed]');
    if (!pressed || event.defaultPrevented) {
      return;
    }
    pressed.setAttribute('aria-pressed', String(pressed.getAttribute('aria-pressed') !== 'true'));
  });
}
