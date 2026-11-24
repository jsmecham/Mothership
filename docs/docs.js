// The docs site's own script, for the overview's playground: a small to-do
// list, dressed by the classes its options name, as a site would set them.

const stage = document.querySelector('.playground-stage');
const tasks = document.getElementById('todo-tasks');
const status = document.getElementById('todo-status');
const empty = document.getElementById('todo-empty');
const clear = /** @type {HTMLButtonElement | null} */ (document.getElementById('todo-clear'));
const hide = /** @type {HTMLInputElement | null} */ (document.getElementById('todo-hide'));
const template = /** @type {HTMLTemplateElement | null} */ (document.getElementById('todo-task'));
const form = /** @type {HTMLFormElement | null} */ (document.getElementById('new-task-form'));

/** Bring the count, the empty state and the rows in line with the tasks. */
function refresh() {
  if (!tasks || !status || !empty || !clear || !hide) return;
  const boxes = [...tasks.querySelectorAll('input')];
  const done = boxes.filter((box) => box.checked);
  status.textContent = boxes.length ? `${done.length} of ${boxes.length} done` : 'No reminders';
  clear.disabled = done.length === 0;
  for (const box of boxes) {
    const row = /** @type {HTMLElement} */ (box.closest('li'));
    row.hidden = hide.checked && box.checked;
  }
  const showing = boxes.some((box) => !(hide.checked && box.checked));
  tasks.hidden = !showing;
  empty.hidden = showing;
}

document.addEventListener('change', (event) => {
  const input = event.target;
  if (!stage || !(input instanceof HTMLInputElement)) return;
  if (input.name === 'accent') {
    stage.classList.remove(...[...stage.classList].filter((name) => name.startsWith('accent-')));
    if (input.value) stage.classList.add(`accent-${input.value}`);
  }
  if (input.name === 'appearance') {
    stage.classList.remove('light', 'dark');
    if (input.value) stage.classList.add(input.value);
  }
  refresh();
});

clear?.addEventListener('click', () => {
  for (const box of tasks?.querySelectorAll('input:checked') ?? []) box.closest('li')?.remove();
  refresh();
});

form?.addEventListener('submit', () => {
  const data = new FormData(form);
  const value = data.get('task');
  const name = typeof value === 'string' ? value.trim() : '';
  const priority = Number(data.get('priority'));
  const row = template?.content.firstElementChild?.cloneNode(true);
  if (!name || !tasks || !(row instanceof HTMLElement)) return;
  if (priority) row.dataset.priority = String(priority);
  row.querySelector('label')?.prepend(`${name} `);
  // A task goes below those that matter as much or more, and above the rest.
  const below = [...tasks.children].find(
    (other) => Number(/** @type {HTMLElement} */ (other).dataset.priority ?? 0) < priority,
  );
  tasks.insertBefore(row, below ?? null);
  form.reset();
  refresh();
});

refresh();
