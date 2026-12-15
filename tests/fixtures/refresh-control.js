// Each refresh lasts until the test ends it, and the page counts them.
const control = /** @type {import('../../elements/refresh-control.js').RefreshControl} */ (
  document.querySelector('refresh-control')
);
let count = 0;
/** @type {() => void} */
let end = () => {};

document.addEventListener('refresh', (event) => {
  count += 1;
  document.body.dataset.refreshes = String(count);
  const { detail } = /** @type {CustomEvent<{ waitUntil: (work: Promise<unknown>) => void }>} */ (
    event
  );
  detail.waitUntil(
    new Promise((resolve) => {
      end = () => resolve(undefined);
    }),
  );
});

document.querySelector('#refresh')?.addEventListener('click', () => void control.refresh());
// The test ends the refresh under way through the window.
Object.assign(window, { endRefresh: () => end() });
