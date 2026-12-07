// The Account example's own JavaScript. It stands in for the server an account
// needs: it takes what the forms send, keeps the account that is signed in for
// as long as the tab is open, and forgets it on the way out. The library does
// the rest.

const KEY = 'mothership-account';
/** How long the stand-in server takes to answer, in milliseconds. */
const DELAY = 600;

/** The account that is signed in, if there is one. */
function account() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** Keep the account that signed in, or forget it. */
function remember(/** @type {{ name: string, email: string } | null} */ value) {
  try {
    if (value) {
      sessionStorage.setItem(KEY, JSON.stringify(value));
    } else {
      sessionStorage.removeItem(KEY);
    }
  } catch {
    // Storage is turned off, and the account page shows its sample instead.
  }
}

/** What a form holds under a name, as text. */
function field(/** @type {HTMLFormElement} */ form, /** @type {string} */ name) {
  const value = new FormData(form).get(name);
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Send a form to the stand-in server: its button is busy until the answer
 * comes, and the page moves on to the account unless the answer is an error.
 */
function send(/** @type {HTMLFormElement} */ form, /** @type {() => boolean} */ accept) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const button = form.querySelector('button:not([type="button"])');
    button?.setAttribute('aria-busy', 'true');
    setTimeout(() => {
      button?.removeAttribute('aria-busy');
      if (!accept()) {
        return;
      }
      const email = field(form, 'email');
      remember({ name: field(form, 'name') || email.split('@')[0] || email, email });
      location.assign(form.action);
    }, DELAY);
  });
}

const signIn = /** @type {HTMLFormElement | null} */ (document.getElementById('sign-in'));
const create = /** @type {HTMLFormElement | null} */ (document.getElementById('create'));
const password = /** @type {HTMLInputElement | null} */ (document.getElementById('password'));
const error = document.getElementById('password-error');

if (signIn && password && error) {
  // The stand-in server knows every address, and no password under eight
  // characters. The error stays until the password is changed.
  send(signIn, () => {
    const wrong = password.value.length < 8;
    error.hidden = !wrong;
    if (wrong) {
      password.setAttribute('aria-invalid', 'true');
    } else {
      password.removeAttribute('aria-invalid');
    }
    if (wrong) {
      password.focus();
    }
    return !wrong;
  });
  password.addEventListener('input', () => {
    error.hidden = true;
    password.removeAttribute('aria-invalid');
  });
}

if (create) {
  send(create, () => true);
}

// The account page shows who signed in, and forgets them when they sign out
// or delete the account.
const signedIn = account();
const name = document.getElementById('account-name');
const email = document.getElementById('account-email');
if (signedIn && name && email) {
  name.textContent = signedIn.name;
  email.textContent = signedIn.email;
}

// The sheet to change the name opens holding the name as it is, and the name
// it is given is the account's from then on.
const sheet = document.getElementById('change-name');
const changeName = /** @type {HTMLFormElement | null} */ (
  document.getElementById('change-name-form')
);
const newName = /** @type {HTMLInputElement | null} */ (document.getElementById('new-name'));
if (sheet && changeName && newName && name && email) {
  sheet.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'open') {
      newName.value = name.textContent ?? '';
    }
  });
  changeName.addEventListener('submit', () => {
    name.textContent = newName.value.trim() || name.textContent;
    remember({ name: name.textContent, email: email.textContent ?? '' });
  });
}

document.getElementById('sign-out')?.addEventListener('click', () => remember(null));

const remove = /** @type {HTMLDialogElement | null} */ (document.getElementById('delete-account'));
remove?.addEventListener('close', () => {
  if (remove.returnValue !== 'delete') {
    return;
  }
  remember(null);
  location.assign('sign-in.html');
});
