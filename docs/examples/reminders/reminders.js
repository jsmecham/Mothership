// The Reminders example's own script: a reminder named in the sheet joins the
// list. The library does the rest.

const reminders = document.getElementById('reminders');
const template = /** @type {HTMLTemplateElement | null} */ (document.getElementById('reminder'));
const form = /** @type {HTMLFormElement | null} */ (document.getElementById('new-reminder-form'));

form?.addEventListener('submit', () => {
  const value = new FormData(form).get('reminder');
  const name = typeof value === 'string' ? value.trim() : '';
  const row = template?.content.firstElementChild?.cloneNode(true);
  if (!name || !reminders || !(row instanceof HTMLElement)) return;
  row.querySelector('label')?.prepend(`${name} `);
  reminders.append(row);
  form.reset();
});
