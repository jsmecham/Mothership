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
 * The folder of the pages beneath a page. An index page stands for its folder,
 * and a page of any other address for the folder of its own name: `/lists`
 * and `/lists.html` for `/lists/`, as a site that writes its addresses
 * without a trailing slash has them.
 *
 * @param {URL} url
 */
function folderBeneath(url) {
  return isIndex(url) ? folderOf(url) : `${url.pathname.replace(/\.html?$/, '')}/`;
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
  if (depthBeneath(to, folderBeneath(from)) > 0) {
    return 'push';
  }
  if (depthBeneath(from, folderBeneath(to)) > 0) {
    return 'pop';
  }
  return null;
}

/**
 * The address of the page this one replaced, as the browser states it. It states
 * none for a page that came from another site or opened first in its tab, and
 * then no direction is named.
 *
 * @param {Window} target
 */
function pageLeft(target) {
  return target.navigation.activation?.from?.url;
}

const TITLES = 'mothership-navigation-titles';
const BACK = 'mothership-navigation-back';
const DECLARED = 'mothership-navigation-declared';
const ARRIVED = 'mothership-navigation-arrived';

/** The type of a move beneath a toolbar that holds its place. */
const HELD = 'held';

/**
 * Whether the page's toolbar holds its place while the page changes beneath it.
 *
 * @param {Document} document
 */
function holdsToolbar(document) {
  return document.querySelector('body > .toolbar.held') !== null;
}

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
  /** @type {Record<string, string>} */
  const titles = JSON.parse(recall(target, TITLES) ?? '{}');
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
 * What the link that began this move said of the way it travels, if one did so
 * moments ago. It is read once.
 *
 * @param {Window} target
 * @returns {string | null}
 */
function declaredBy(target) {
  const { type = null, at = 0 } = JSON.parse(recall(target, DECLARED) ?? '{}');
  note(target, DECLARED, '{}');
  return Date.now() - at < 3000 ? type : null;
}

/**
 * The addresses whose pages this document keeps as one stack, as the page says
 * them: `<meta name="navigation-stack" content="*">` holds a URL pattern,
 * read against the page's own address as `URLPattern` reads it, so `*` is
 * every page in the page's folder and beneath it, and `../{*}` every page in
 * the folder above. A page that says none keeps no stack, and every move from
 * it loads a document.
 *
 * @param {Window} target
 * @returns {URLPattern | null}
 */
function stackOf(target) {
  const said = target.document.querySelector('meta[name="navigation-stack"]');
  const pattern = said?.getAttribute('content');
  if (!pattern) {
    return null;
  }
  try {
    return new URLPattern(pattern, target.document.baseURI);
  } catch {
    return null;
  }
}

/**
 * A page out of the document: what the body held, the attributes it had, the
 * title the document went by and, for a page a person has left, how far they
 * had scrolled it.
 *
 * @typedef {{
 *   nodes: DocumentFragment,
 *   attributes: [string, string][],
 *   title: string,
 *   scrolled?: [number, number],
 * }} Page
 */

/**
 * Lift a page out of a document, whole. The nodes are moved, not copied, so
 * what a person typed, checked and opened in them stays as it was.
 *
 * @param {Document} from The document the page is in.
 * @param {Document} to The document that keeps it.
 * @returns {Page}
 */
function lift(from, to) {
  const nodes = to.createDocumentFragment();
  nodes.append(...from.body.childNodes);
  return {
    nodes,
    // A style written on the body is not carried: a policy may refuse it.
    attributes: [...from.body.attributes]
      .filter(({ name }) => name !== 'style')
      .map(({ name, value }) => [name, value]),
    title: from.title,
  };
}

/**
 * Set a page in the document, whose body is empty.
 *
 * @param {Document} document
 * @param {Page} page
 */
function set(document, page) {
  const { body } = document;
  for (const name of body.getAttributeNames()) {
    if (name !== 'style') {
      body.removeAttribute(name);
    }
  }
  for (const [name, value] of page.attributes) {
    body.setAttribute(name, value);
  }
  body.append(page.nodes);
  document.title = page.title;
}

/**
 * Load the document at an address, parsed and inert: its JavaScript has not
 * run and never will. The browser parses the response itself, so no markup
 * passes through a string and a policy of trusted types has nothing to refuse.
 * An answer that is not a page at that address, such as an error, a redirect
 * or a file, is refused.
 *
 * @param {string} url
 * @param {AbortSignal} signal
 * @returns {Promise<Document>}
 */
function load(url, signal) {
  return new Promise((loaded, refused) => {
    const request = new XMLHttpRequest();
    request.open('GET', url);
    request.responseType = 'document';
    request.setRequestHeader('Accept', 'text/html');
    request.addEventListener('load', () => {
      const page = request.responseXML;
      const [asked, answered] = [new URL(url), new URL(request.responseURL || url)];
      if (
        page?.contentType === 'text/html' &&
        request.status >= 200 &&
        request.status < 300 &&
        asked.pathname === answered.pathname &&
        asked.search === answered.search
      ) {
        loaded(page);
      } else {
        refused(new Error(`No page at ${url}`));
      }
    });
    request.addEventListener('error', () => refused(new Error(`No answer from ${url}`)));
    signal.addEventListener('abort', () => {
      request.abort();
      refused(signal.reason);
    });
    request.send();
  });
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
 * A page that names a navigation stack keeps the pages of that stack in one
 * document. A move to an address in the stack loads that page and sets it in
 * place of this one, which is kept, whole, for as long as the tab's history
 * holds its entry: going back to it sets it down again as it was left. The
 * tab's history is the stack, so `navigation.navigate()` pushes a page and
 * `navigation.back()` pops one, and a move travels the way it would between
 * documents. The document hears `arrive` once a page is set in it.
 *
 * @param {Window} [target]
 */
export function enhanceNavigation(target = window) {
  const { document } = target;

  document.addEventListener('DOMContentLoaded', () => pointBack(target));

  // Chrome learns that a page takes part in transitions only as it works out
  // the page's styles, and may reveal the page before it has, dropping the
  // transition. Asking for a style has it work them out first.
  void target.getComputedStyle(document.documentElement).color;

  // A back button whose page is the one before this goes back to it, so the
  // tab's history shrinks as a stack does instead of growing.
  document.addEventListener('click', (event) => {
    const link = /** @type {Element} */ (event.target).closest?.('body > .toolbar > a.back');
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
    const link = /** @type {Element} */ (event.target).closest?.('a[data-transition]');
    if (!link || event.defaultPrevented) {
      return;
    }
    const declared = { type: link.getAttribute('data-transition'), at: Date.now() };
    note(target, DECLARED, JSON.stringify(declared));
  });

  target.addEventListener('pagehide', () => {
    /** @type {Record<string, string>} */
    const titles = JSON.parse(recall(target, TITLES) ?? '{}');
    titles[target.location.pathname] = nameOf(document);
    note(target, TITLES, JSON.stringify(titles));
  });

  target.addEventListener('pagereveal', (event) => {
    pointBack(target);
    // A back button's move began moments ago, and goes back wherever it leads.
    const wentBack =
      Date.now() - Number(recall(target, BACK) ?? 0) < 3000 ||
      target.navigation.activation?.navigationType === 'traverse';
    note(target, BACK, '0');
    const from = pageLeft(target);
    const here = new URL(target.location.href);

    const declared = declaredBy(target);

    /** How each page was arrived at, so that going back from it retraces the way. */
    /** @type {Record<string, string>} */
    const arrived = JSON.parse(recall(target, ARRIVED) ?? '{}');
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
    if (holdsToolbar(document)) {
      event.viewTransition?.types.add(HELD);
    }
  });

  /** The pages of the stack that are out of the document, by their history entry. */
  /** @type {Map<string, Page>} */
  const kept = new Map();
  /** The way each entry's page arrived, so that a traversal retraces it. */
  /** @type {Map<string, string | null>} */
  const ways = new Map();
  /** The entry whose page is in the document. */
  let shown = target.navigation.currentEntry?.key;
  /**
   * The stack the page a person arrived at names. It is read once, against
   * that page's address: the pages that follow it are set in its document,
   * under its head.
   *
   * @type {URLPattern | null}
   */
  let stack = null;

  target.navigation.addEventListener('navigate', (event) => {
    stack ??= stackOf(target);
    const { destination, navigationType: type } = event;
    const from = target.navigation.currentEntry;
    if (!stack || !from || !event.canIntercept || !stack.test(destination.url)) {
      return;
    }
    // A move within the page, a reload, a download and a form's answer are the
    // browser's, and so is a move the page has already made itself.
    if (event.hashChange || event.downloadRequest !== null || event.formData) {
      return;
    }
    if (type === 'reload' || (type !== 'traverse' && destination.sameDocument)) {
      return;
    }

    /** @type {string | null} */
    let direction;
    if (type === 'traverse') {
      direction =
        destination.index < from.index
          ? (WAY_BACK[/** @type {keyof typeof WAY_BACK} */ (ways.get(from.key))] ?? 'pop')
          : (ways.get(destination.key) ?? 'push');
    } else {
      const declared = declaredBy(target);
      direction =
        declared ??
        directionOf(new URL(from.url ?? target.location.href), new URL(destination.url));
      direction = direction === 'dissolve' ? null : direction;
    }

    // The page is still the one being left, and is named for the back button
    // of the page that follows it.
    /** @type {Record<string, string>} */
    const titles = JSON.parse(recall(target, TITLES) ?? '{}');
    titles[target.location.pathname] = nameOf(document);
    note(target, TITLES, JSON.stringify(titles));

    /** @type {[number, number]} */
    const scrolled = [target.scrollX, target.scrollY];

    event.intercept({
      // The page scrolls as it is set down, so the transition shows it in place.
      scroll: 'manual',
      async handler() {
        let page = kept.get(destination.key);
        const restored = Boolean(page);
        if (!page) {
          try {
            page = lift(await load(destination.url, event.signal), document);
          } catch {
            // What cannot be set in this document is the browser's to load, or
            // to explain. A move that gave way to another is left to that one.
            if (!event.signal.aborted) {
              target.location.reload();
            }
            return;
          }
        }
        const arriving = page;

        const exchange = () => {
          if (event.signal.aborted) {
            return;
          }
          // What is open over the page closes with it.
          for (const dialog of document.querySelectorAll('dialog[open]')) {
            /** @type {HTMLDialogElement} */ (dialog).close();
          }
          for (const popover of document.querySelectorAll(':popover-open')) {
            /** @type {HTMLElement} */ (popover).hidePopover();
          }
          const leaving = lift(document, document);
          leaving.scrolled = scrolled;
          // A page that is replaced has no entry left to go back to.
          if (shown && type !== 'replace') {
            keep(shown, leaving);
          }
          const entry = target.navigation.currentEntry;
          if (entry) {
            kept.delete(entry.key);
            shown = entry.key;
            if (type !== 'traverse') {
              ways.set(entry.key, direction);
            }
          }
          set(document, arriving);
          // The page is simply there, where it was left or at its top: it does
          // not travel there, however a link within a page scrolls.
          if (arriving.scrolled) {
            const [left, top] = arriving.scrolled;
            target.scrollTo({ left, top, behavior: 'instant' });
          } else {
            const { style } = document.documentElement;
            const scrolling = style.scrollBehavior;
            style.scrollBehavior = 'auto';
            // Read back, so that the browser scrolls by this value and not the last.
            void target.getComputedStyle(document.documentElement).scrollBehavior;
            event.scroll();
            style.scrollBehavior = scrolling;
          }
          pointBack(target);
          document.dispatchEvent(new CustomEvent('arrive', { detail: { direction, restored } }));
        };

        // A browser that has shown the move itself, as a swipe back does, is
        // not followed by another.
        if (event.hasUAVisualTransition) {
          exchange();
          return;
        }
        const types = direction ? [direction] : [];
        const transition = document.startViewTransition({
          update: exchange,
          types: holdsToolbar(document) ? [...types, HELD] : types,
        });
        // A transition the browser skips, as in a hidden tab, still exchanges.
        transition.ready.catch(() => {});
        await transition.updateCallbackDone;
      },
    });
  });

  /**
   * Keep a page for as long as the tab's history holds its entry.
   *
   * @param {string} key
   * @param {Page} page
   */
  function keep(key, page) {
    kept.set(key, page);
    const entry = target.navigation.entries().find((entry) => entry.key === key);
    entry?.addEventListener(
      'dispose',
      () => {
        kept.delete(key);
        ways.delete(key);
      },
      { once: true },
    );
  }
}
