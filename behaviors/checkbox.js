/**
 * Keep a checkbox that stands for others in step with them. Such a checkbox
 * names the ones it stands for in `aria-controls`: it is checked when all of
 * them are, mixed when only some are, and checking or clearing it checks or
 * clears them all.
 *
 * @param {Document} [target]
 */
export function enhanceCheckboxes(target = document) {
  /** @param {HTMLInputElement} parent */
  const controlled = (parent) =>
    (parent.getAttribute('aria-controls') ?? '')
      .split(/\s+/)
      .map((id) => target.getElementById(id))
      .filter((box) => box instanceof HTMLInputElement);

  /** @param {HTMLInputElement} parent */
  const reflect = (parent) => {
    const boxes = controlled(parent);
    const on = boxes.filter((box) => box.checked).length;
    parent.checked = boxes.length > 0 && on === boxes.length;
    parent.indeterminate = on > 0 && on < boxes.length;
  };

  const parents = () =>
    [...target.querySelectorAll('input[type="checkbox"][aria-controls]')].filter(
      (box) => box instanceof HTMLInputElement,
    );

  // A checkbox may stand for some that stand for others in turn, so the
  // innermost are brought into step first.
  const reflectAll = () => {
    for (const parent of parents().reverse()) {
      reflect(parent);
    }
  };

  target.addEventListener('change', (event) => {
    const box = event.target;
    if (!(box instanceof HTMLInputElement) || box.type !== 'checkbox') {
      return;
    }
    if (box.hasAttribute('aria-controls')) {
      for (const other of controlled(box)) {
        other.checked = box.checked;
      }
    }
    reflectAll();
  });
  // A browser may put a page's checkboxes back as a person left them, after
  // the page has loaded.
  target.defaultView?.addEventListener('pageshow', reflectAll);
  // A navigation stack sets a page in the document that is already shown.
  target.addEventListener('arrive', reflectAll);
  reflectAll();
}
