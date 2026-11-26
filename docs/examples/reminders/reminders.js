// The Reminders example's own JavaScript: it counts the reminders, searches
// them, adds the one named in the sheet where its priority puts it, and hides
// or clears the completed ones. The library does the rest.

const reminders = document.getElementById('reminders');
const status = document.getElementById('reminders-status');
const empty = document.getElementById('reminders-empty');
const noneFound = document.getElementById('reminders-none-found');
const clear = /** @type {HTMLButtonElement | null} */ (document.getElementById('clear-completed'));
const hide = /** @type {HTMLInputElement | null} */ (document.getElementById('hide-completed'));
const search = /** @type {HTMLInputElement | null} */ (document.getElementById('reminders-search'));
const template = /** @type {HTMLTemplateElement | null} */ (document.getElementById('reminder'));
const form = /** @type {HTMLFormElement | null} */ (document.getElementById('new-reminder-form'));

/** Bring the count, the empty state and the rows in line with the reminders. */
function refresh() {
  if (!reminders || !status || !empty || !clear || !hide) return;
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
  if (noneFound) noneFound.hidden = showing || !term;
}

document.addEventListener('change', refresh);
search?.addEventListener('input', refresh);

clear?.addEventListener('click', () => {
  for (const box of reminders?.querySelectorAll('input:checked') ?? []) box.closest('li')?.remove();
  refresh();
});

form?.addEventListener('submit', () => {
  const data = new FormData(form);
  const value = data.get('reminder');
  const name = typeof value === 'string' ? value.trim() : '';
  const priority = Number(data.get('priority'));
  const row = template?.content.firstElementChild?.cloneNode(true);
  if (!name || !reminders || !(row instanceof HTMLElement)) return;
  if (priority) row.dataset.priority = String(priority);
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
