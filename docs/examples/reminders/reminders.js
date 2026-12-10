// The Reminders example's own JavaScript: it counts the reminders, searches
// them, adds the one named in the sheet where its priority puts it, completes
// them all, hides or clears the completed ones, asks before it throws anything
// away, and charts each list's open and completed reminders. The library does
// the rest.

/** @import { CategoryChart } from '../../../charts/category-chart.js' */

const reminders = document.getElementById('reminders');
const status = document.getElementById('reminders-status');
const empty = document.getElementById('reminders-empty');
const noneFound = document.getElementById('reminders-none-found');
const clear = /** @type {HTMLButtonElement | null} */ (document.getElementById('clear-completed'));
const hide = /** @type {HTMLInputElement | null} */ (document.getElementById('hide-completed'));
const search = /** @type {HTMLInputElement | null} */ (document.getElementById('reminders-search'));
const template = /** @type {HTMLTemplateElement | null} */ (document.getElementById('reminder'));
const form = /** @type {HTMLFormElement | null} */ (document.getElementById('new-reminder-form'));
const sheet = document.getElementById('new-reminder');
const title = /** @type {HTMLInputElement | null} */ (document.getElementById('reminder-name'));
const discard = document.getElementById('discard-reminder');
const completeAll = document.getElementById('complete-all');
const confirmClear = /** @type {HTMLDialogElement | null} */ (
  document.getElementById('confirm-clear')
);

/** Bring the count, the empty state and the rows in line with the reminders. */
function refresh() {
  if (!reminders || !status || !empty || !clear || !hide) {
    return;
  }
  const boxes = [...reminders.querySelectorAll('input')];
  const done = boxes.filter((box) => box.checked);
  status.textContent = boxes.length ? `${done.length} of ${boxes.length} done` : 'No reminders';
  clear.disabled = done.length === 0;
  const term = search?.value.trim().toLowerCase() ?? '';
  let showing = false;
  for (const box of boxes) {
    const row = /** @type {HTMLElement} */ (box.closest('li'));
    const found = (row.textContent ?? '').toLowerCase().includes(term);
    row.hidden = !found || (hide.checked && box.checked);
    showing ||= !row.hidden;
  }
  reminders.hidden = !showing;
  // One empty state for a list with nothing left in it, another for a search
  // that found nothing.
  empty.hidden = showing || Boolean(term && noneFound);
  if (noneFound) {
    noneFound.hidden = showing || !term;
  }
}

document.addEventListener('change', refresh);
search?.addEventListener('input', refresh);

/** Delete the completed reminders. */
function clearCompleted() {
  for (const box of reminders?.querySelectorAll('input:checked') ?? []) {
    box.closest('li')?.remove();
  }
  refresh();
}

// Where the page has an alert that asks first, the button opens it and the
// answer decides. Elsewhere the button clears at once.
if (confirmClear) {
  confirmClear.addEventListener('close', () => {
    if (confirmClear.returnValue === 'clear') {
      clearCompleted();
    }
    confirmClear.returnValue = '';
  });
} else {
  clear?.addEventListener('click', clearCompleted);
}

completeAll?.addEventListener('click', () => {
  for (const box of reminders?.querySelectorAll('input') ?? []) {
    box.checked = true;
  }
  refresh();
});

// A reminder that has been named is not thrown away by a stray tap: dismissing
// the sheet asks first, in an action sheet beside Cancel.
sheet?.addEventListener('cancel', (event) => {
  if (!discard || !title?.value.trim()) {
    return;
  }
  event.preventDefault();
  discard.showPopover();
});
discard?.addEventListener('click', () => discard.hidePopover());
sheet?.addEventListener('close', () => form?.reset());

form?.addEventListener('submit', () => {
  const data = new FormData(form);
  const value = data.get('reminder');
  const name = typeof value === 'string' ? value.trim() : '';
  const priority = Number(data.get('priority'));
  const row = template?.content.firstElementChild?.cloneNode(true);
  if (!name || !reminders || !(row instanceof HTMLElement)) {
    return;
  }
  if (priority) {
    row.dataset.priority = String(priority);
  }
  row.querySelector('label')?.prepend(`${name} `);
  // A reminder goes below those that matter as much or more, and above the rest.
  const below = [...reminders.children].find(
    (other) => Number(/** @type {HTMLElement} */ (other).dataset.priority ?? 0) < priority,
  );
  reminders.insertBefore(row, below ?? null);
  form.reset();
  refresh();
});

refresh();

// The chart of the lists, on the page of lists: each list's open and
// completed reminders.
const chart = /** @type {CategoryChart | null} */ (document.getElementById('lists-chart'));
if (chart) {
  chart.formatY = (value) => value.toFixed(0);
  // Whole reminders: an axis up to four, with a tick at each.
  chart.domainY = [0, 4];
  chart.categories = ['Today', 'Groceries'];
  chart.series = [
    { id: 'open', label: 'Open', values: [{ value: 2 }, { value: 2 }] },
    { id: 'completed', label: 'Completed', values: [{ value: 2 }, { value: 1 }] },
  ];
}
