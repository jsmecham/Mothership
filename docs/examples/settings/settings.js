// The Settings example's own JavaScript: each setting takes effect as it is
// changed. The appearance and the accent are classes on the page, and the text
// size is the size of the root's text. The library does the rest.

const root = document.documentElement;
const page = document.body;

/** Replace the classes one setting chose with the one it chooses now. */
function choose(/** @type {string[]} */ names, /** @type {string} */ name) {
  page.classList.remove(...names);
  if (name) {
    page.classList.add(name);
  }
}

document.addEventListener('input', (event) => {
  const control = event.target;
  if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)) {
    return;
  }
  if (control.name === 'appearance') {
    choose(['light', 'dark'], control.value);
  }
  if (control.name === 'accent' && control instanceof HTMLSelectElement) {
    const accents = [...control.options].map((option) => option.value && `accent-${option.value}`);
    choose(accents.filter(Boolean), control.value && `accent-${control.value}`);
  }
  if (control.name === 'text-size') {
    root.style.fontSize = `${control.value}px`;
  }
  if (control.name === 'notifications' && control instanceof HTMLInputElement) {
    for (const name of ['summary', 'sound']) {
      const other = document.querySelector(`[name="${name}"]`);
      if (other instanceof HTMLInputElement || other instanceof HTMLSelectElement) {
        other.disabled = !control.checked;
      }
    }
  }
});
