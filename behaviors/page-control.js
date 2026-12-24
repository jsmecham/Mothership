/**
 * The links of every page control that lead to a page of a paged scroll view,
 * with the page each leads to.
 *
 * @param {Document} document
 * @param {Element} pages
 */
function dotsFor(document, pages) {
  /** @type {Array<{ link: HTMLAnchorElement, page: Element }>} */
  const dots = [];
  for (const link of document.querySelectorAll('.page-control > a[href^="#"]')) {
    const dot = /** @type {HTMLAnchorElement} */ (link);
    const page = document.getElementById(decodeURIComponent(dot.hash.slice(1)));
    if (page?.parentElement === pages) {
      dots.push({ link: dot, page });
    }
  }
  return dots;
}

/**
 * Mark the dot of the page nearest the middle of the view, and no other.
 *
 * @param {Document} document
 * @param {Element} pages
 */
function mark(document, pages) {
  const view = pages.getBoundingClientRect();
  const middle = view.left + view.width / 2;
  const distance = (/** @type {Element} */ page) => {
    const box = page.getBoundingClientRect();
    return Math.abs(box.left + box.width / 2 - middle);
  };
  const dots = dotsFor(document, pages);
  if (dots.length === 0) {
    return;
  }
  const nearest = dots.reduce((best, dot) =>
    distance(dot.page) < distance(best.page) ? dot : best,
  );
  for (const dot of dots) {
    if (dot === nearest) {
      dot.link.setAttribute('aria-current', 'true');
    } else {
      dot.link.removeAttribute('aria-current');
    }
  }
}

/**
 * Keep a page control in step with the paged scroll view it leads to: the dot of
 * the page in view is marked as the view scrolls, and a dot brings its page into
 * view without leaving the page or adding to its history. Without it a dot is a
 * link that jumps to its page.
 *
 * @param {Window & typeof globalThis} [target]
 */
export function enhancePageControls(target = window) {
  const { document } = target;
  /** @type {Set<Element>} */
  const waiting = new Set();

  // Scrolling does not bubble, so every scroll is heard on its way down.
  document.addEventListener(
    'scroll',
    (event) => {
      const pages = event.target;
      if (!(pages instanceof target.Element) || !pages.matches('.pages')) {
        return;
      }
      if (waiting.has(pages)) {
        return;
      }
      waiting.add(pages);
      target.requestAnimationFrame(() => {
        waiting.delete(pages);
        mark(document, pages);
      });
    },
    { capture: true, passive: true },
  );

  document.addEventListener('click', (event) => {
    const link = /** @type {Element} */ (event.target).closest?.('.page-control > a[href^="#"]');
    if (!link || event.defaultPrevented) {
      return;
    }
    const dot = /** @type {HTMLAnchorElement} */ (link);
    const page = document.getElementById(decodeURIComponent(dot.hash.slice(1)));
    if (!page?.parentElement?.matches('.pages')) {
      return;
    }
    event.preventDefault();
    const still = target.matchMedia('(prefers-reduced-motion: reduce)').matches;
    page.scrollIntoView({
      behavior: still ? 'instant' : 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  });

  // A page opened at one of its pages starts with that page's dot marked,
  // whether the browser shows it or a navigation stack sets it in the document.
  const markAll = () => {
    for (const pages of document.querySelectorAll('.pages')) {
      mark(document, pages);
    }
  };
  target.addEventListener('pageshow', markAll);
  document.addEventListener('arrive', markAll);
}
