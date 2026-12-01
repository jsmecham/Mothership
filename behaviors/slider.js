/**
 * Tell each slider how far along its track its thumb is, as the custom property
 * `--slider-value` from 0 to 1, so the stylesheet can draw the track with round
 * ends and fill it up to the thumb. A slider it has not reached draws a track
 * with square ends.
 *
 * @param {Document} [target]
 */
export function enhanceSliders(target = document) {
  target.addEventListener('input', (event) => update(event.target));
  // A form puts its sliders back after its reset event has been heard.
  target.addEventListener('reset', (event) => {
    const form = event.target;
    if (form instanceof HTMLFormElement) {
      setTimeout(() => updateAll(form));
    }
  });
  // Sliders that arrive later are told as they arrive.
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) {
          continue;
        }
        update(node);
        updateAll(node);
      }
    }
  }).observe(target, { childList: true, subtree: true });
  updateAll(target);
}

/**
 * Set a slider's `--slider-value` from where its thumb is.
 *
 * @param {unknown} slider
 */
function update(slider) {
  if (!(slider instanceof HTMLInputElement) || slider.type !== 'range') {
    return;
  }
  const least = Number(slider.min || 0);
  const most = Number(slider.max || 100);
  const along = most > least ? (Number(slider.value) - least) / (most - least) : 0;
  slider.style.setProperty('--slider-value', String(along));
}

/**
 * Update every slider within a part of the page.
 *
 * @param {ParentNode} within
 */
function updateAll(within) {
  within.querySelectorAll('input[type="range"]').forEach(update);
}
