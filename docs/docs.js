// The docs site's own JavaScript, for the overview's playground: it dresses the
// Reminders example in the classes its options name, as a site would set them.

const stage = document.querySelector('.playground-stage');

document.addEventListener('change', (event) => {
  const input = event.target;
  if (!stage || !(input instanceof HTMLInputElement)) {
    return;
  }
  if (input.name === 'accent') {
    stage.classList.remove(...[...stage.classList].filter((name) => name.startsWith('accent-')));
    if (input.value) {
      stage.classList.add(`accent-${input.value}`);
    }
  }
  if (input.name === 'appearance') {
    stage.classList.remove('light', 'dark');
    if (input.value) {
      stage.classList.add(input.value);
    }
  }
});
