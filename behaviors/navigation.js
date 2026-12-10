/**
 * The folder a page lives in. A folder's index page stands for the folder, so
 * every other page in it is one level deeper.
 *
 * @param {URL} url
 */
function folderOf(url) {
  return url.pathname.replace(/[^/]*$/, '');
}

/**
 * @param {URL} url
 */
function isIndex(url) {
  return /\/(index\.html?)?$/.test(url.pathname);
}

/**
 * How deep a page sits beneath a folder, or -1 if it is not beneath it.
 *
 * @param {URL} url
 * @param {string} folder
 */
function depthBeneath(url, folder) {
  if (!url.pathname.startsWith(folder)) {
    return -1;
  }
  const rest = url.pathname.slice(folder.length).split('/').filter(Boolean);
  return isIndex(url) && /^index\.html?$/.test(rest.at(-1) ?? '') ? rest.length - 1 : rest.length;
}

/**
 * Name the move from one page to another: `push` when the destination lies
 * beneath the page left behind, `pop` when it lies above it, and nothing when
 * the two are neighbors.
 *
 * @param {URL} from
 * @param {URL} to
 * @returns {'push' | 'pop' | null}
 */
export function directionOf(from, to) {
  if (from.origin !== to.origin || from.pathname === to.pathname) {
    return null;
  }
  if (isIndex(from) && depthBeneath(to, folderOf(from)) > 0) {
    return 'push';
  }
  if (isIndex(to) && depthBeneath(from, folderOf(to)) > 0) {
    return 'pop';
  }
  return null;
}

const LEFT = 'mothership-navigation-left';

/**
 * The address of the page this one replaced. The browser states it where it can;
 * elsewhere each page notes its own address on the way out. Storage may be
 * unavailable, and then no direction is named.
 *
 * @param {Window} target
 */
function pageLeft(target) {
  return target.navigation?.activation?.from?.url ?? recall(target, LEFT);
}

const TITLES = 'mothership-navigation-titles';
const BACK = 'mothership-navigation-back';
const DECLARED = 'mothership-navigation-declared';
const ARRIVED = 'mothership-navigation-arrived';

/** How long ago, in milliseconds, a move that began on the page before still counts. */
const RECENT = 3000;

/** The way back from each way in: what a page that arrived one way leaves by. */
const WAY_BACK = /** @type {const} */ ({ push: 'pop', present: 'dismiss' });

/**
 * Read a stored value, or nothing where storage is unavailable.
 *
 * @param {Window} target
 * @param {string} key
 */
function recall(target, key) {
  try {
    return target.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * What the tab's storage holds under `key` as an object, or an empty one where
 * it holds nothing that reads as one.
 *
 * @param {Window} target
 * @param {string} key
 * @returns {Record<string, unknown>}
 */
function recallObject(target, key) {
  try {
    const value = JSON.parse(recall(target, key) ?? '{}');
    return value !== null && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/**
 * @param {Window} target
 * @param {string} key
 * @param {string} value
 */
function note(target, key, value) {
  try {
    target.sessionStorage.setItem(key, value);
  } catch {
    // Without storage the browser's own account is the only one.
  }
}

/**
 * The page a back button returns to: the one before this in the tab's history,
 * unless that page lies beneath this one. A stack keeps no page it has popped,
 * so a page reached by going up leads on up, not back down.
 *
 * @param {Window} target
 * @returns {{ url: string, title: string | null } | null}
 */
function pageBefore(target) {
  const history = target.navigation;
  const current = history?.currentEntry;
  if (!history || !current || current.index < 1) {
    return null;
  }
  const url = history.entries()[current.index - 1]?.url;
  if (!url) {
    return null;
  }
  const [before, here] = [new URL(url), new URL(target.location.href)];
  if (before.pathname === here.pathname || directionOf(here, before) === 'push') {
    return null;
  }
  const titles = /** @type {Record<string, string>} */ (recallObject(target, TITLES));
  return { url, title: titles[before.pathname] ?? null };
}

/**
 * The name a page goes by on another page's back button: its bar's title, or
 * the document's.
 *
 * @param {Document} document
 */
function nameOf(document) {
  const title = document.querySelector('body > .toolbar > :is(h1, h2, h3, .title)');
  return (title?.textContent ?? document.title).trim();
}

/**
 * Point each bar's back button at the page before this one, by its name. The
 * link as written, to the page above, is what remains where there is no page
 * before or no way to know it.
 *
 * @param {Window} target
 */
function pointBack(target) {
  const before = pageBefore(target);
  if (!before) {
    return;
  }
  for (const link of target.document.querySelectorAll('body > .toolbar > a.back')) {
    const back = /** @type {HTMLAnchorElement} */ (link);
    back.href = before.url;
    if (before.title) {
      back.textContent = before.title;
    }
  }
}

/**
 * Tell each transition between pages which way it travels, so going deeper and
 * coming back slide while a move between neighbors dissolves. A link says so
 * itself with `data-transition`, and going back from the page it led to
 * retraces the way. Loaded with
 * `blocking="render"`, this runs before the arriving page is first shown.
 *
 * A bar's back button returns to the page before this one, as a stack does,
 * and that move pops.
 *
 * @param {Window} [target]
 */
export function enhanceNavigation(target = window) {
  const { document } = target;

  document.addEventListener('DOMContentLoaded', () => pointBack(target));

  // A back button whose page is the one before this goes back to it, so the
  // tab's history shrinks as a stack does instead of growing.
  document.addEventListener('click', (event) => {
    const link =
      event.target instanceof Element ? event.target.closest('body > .toolbar > a.back') : null;
    if (!link || !pageBefore(target) || event.defaultPrevented) {
      return;
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    note(target, BACK, String(Date.now()));
    target.history.back();
  });

  // A link may say which way it travels, where the folders do not: `push` or
  // `pop`, `present` for a page that rises over this one, `dismiss` for the way
  // back down, or `dissolve` to say that it does not travel at all.
  document.addEventListener('click', (event) => {
    const link =
      event.target instanceof Element ? event.target.closest('a[data-transition]') : null;
    if (!link || event.defaultPrevented) {
      return;
    }
    const declared = { type: link.getAttribute('data-transition'), at: Date.now() };
    note(target, DECLARED, JSON.stringify(declared));
  });

  target.addEventListener('pagehide', () => {
    note(target, LEFT, target.location.href);
    const titles = /** @type {Record<string, string>} */ (recallObject(target, TITLES));
    titles[target.location.pathname] = nameOf(document);
    note(target, TITLES, JSON.stringify(titles));
  });

  target.addEventListener('pagereveal', (event) => {
    pointBack(target);
    // A back button's move began moments ago, and goes back wherever it leads.
    const wentBack =
      Date.now() - Number(recall(target, BACK) ?? 0) < RECENT ||
      target.navigation?.activation?.navigationType === 'traverse';
    note(target, BACK, '0');
    const from = pageLeft(target);
    const here = new URL(target.location.href);

    // What the link that led here said, if one did so moments ago.
    const { type: said = null, at = 0 } = /** @type {{ type?: string | null, at?: number }} */ (
      recallObject(target, DECLARED)
    );
    note(target, DECLARED, '{}');
    const declared = Date.now() - at < RECENT ? said : null;

    // How each page was arrived at, so that going back from it retraces the way.
    const arrived = /** @type {Record<string, string>} */ (recallObject(target, ARRIVED));
    const left = from ? new URL(from).pathname : '';
    const retraced = WAY_BACK[/** @type {keyof typeof WAY_BACK} */ (arrived[left])];

    let direction;
    if (declared) {
      direction = declared === 'dissolve' ? null : declared;
      if (declared in WAY_BACK) {
        arrived[here.pathname] = declared;
      } else {
        delete arrived[here.pathname];
      }
      note(target, ARRIVED, JSON.stringify(arrived));
    } else if (wentBack) {
      direction = retraced ?? 'pop';
    } else {
      direction = from && directionOf(new URL(from), here);
    }
    if (direction) {
      event.viewTransition?.types.add(direction);
    }
  });
}
