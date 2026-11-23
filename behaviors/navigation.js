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
  if (!url.pathname.startsWith(folder)) return -1;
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
  if (from.origin !== to.origin || from.pathname === to.pathname) return null;
  if (isIndex(from) && depthBeneath(to, folderOf(from)) > 0) return 'push';
  if (isIndex(to) && depthBeneath(from, folderOf(to)) > 0) return 'pop';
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
 * Tell each transition between pages which way it travels, so going deeper and
 * coming back slide while a move between neighbors dissolves. Loaded with
 * `blocking="render"`, this runs before the arriving page is first shown.
 *
 * @param {Window} [target]
 */
export function enhanceNavigation(target = window) {
  target.addEventListener('pagehide', () => {
    note(target, LEFT, target.location.href);
  });

  target.addEventListener('pagereveal', (event) => {
    const from = pageLeft(target);
    const direction = from && directionOf(new URL(from), new URL(target.location.href));
    if (direction) event.viewTransition?.types.add(direction);
  });
}
