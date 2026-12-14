// What the charts share in drawing: SVG nodes made and reused rather than
// rebuilt, attributes and text written only when they change, text into the
// node that holds it, and one drawing per animation frame.

const NAMESPACE = 'http://www.w3.org/2000/svg';

/**
 * A new SVG element, with its class.
 *
 * @template {keyof SVGElementTagNameMap} K
 * @param {K} name
 * @param {string} [className]
 * @returns {SVGElementTagNameMap[K]}
 */
export function svg(name, className) {
  const element = document.createElementNS(NAMESPACE, name);
  if (className !== undefined) {
    element.setAttribute('class', className);
  }
  return element;
}

/**
 * Sets or, with null, removes an attribute, only when it changed.
 *
 * @param {Element} element
 * @param {string} name
 * @param {string | number | null} value
 */
export function set(element, name, value) {
  if (value === null) {
    if (element.hasAttribute(name)) {
      element.removeAttribute(name);
    }
    return;
  }
  const text = String(value);
  if (element.getAttribute(name) !== text) {
    element.setAttribute(name, text);
  }
}

/**
 * Sets an element's text, only when it changed. Text an element already holds
 * as its one node is written into that node, which changes no list of children
 * and so leaves the page's styles as they are.
 *
 * @param {Element} element
 * @param {string} value
 */
export function text(element, value) {
  const node = element.firstChild;
  if (node instanceof Text && node === element.lastChild && value !== '') {
    if (node.data !== value) {
      node.data = value;
    }
    return;
  }
  if (element.textContent !== value) {
    element.textContent = value;
  }
}

/**
 * Shows or hides an element; the stylesheet gives `hidden` its meaning inside
 * an SVG.
 *
 * @param {Element} element
 * @param {boolean} shown
 */
export function show(element, shown) {
  set(element, 'hidden', shown ? null : '');
}

/**
 * The children of `container`, one per key and in the keys' order: a child
 * whose `data-key` is among them is kept, a missing one is made by `create`,
 * and the others are removed.
 *
 * @template {Element} E
 * @param {Element} container
 * @param {ReadonlyArray<string>} keys
 * @param {() => E} create
 * @returns {Array<E>}
 */
export function keyed(container, keys, create) {
  /** @type {Map<string, Element>} */
  const existing = new Map();
  for (const child of container.children) {
    const key = child.getAttribute('data-key');
    if (key !== null) {
      existing.set(key, child);
    }
  }
  /** @type {Array<E>} */
  const out = [];
  let cursor = container.firstElementChild;
  for (const key of keys) {
    let element = /** @type {E | undefined} */ (existing.get(key));
    if (element) {
      existing.delete(key);
    } else {
      element = create();
      element.setAttribute('data-key', key);
    }
    if (element === cursor) {
      cursor = cursor.nextElementSibling;
    } else {
      container.insertBefore(element, cursor);
    }
    out.push(element);
  }
  for (const stale of existing.values()) {
    stale.remove();
  }
  return out;
}

/**
 * The first `count` children of `container`, made by `create` where there are
 * too few.
 *
 * @template {Element} E
 * @param {Element} container
 * @param {number} count
 * @param {() => E} create
 * @returns {Array<E>}
 */
export function pool(container, count, create) {
  while (container.childElementCount > count) {
    container.lastElementChild?.remove();
  }
  while (container.childElementCount < count) {
    container.append(create());
  }
  return /** @type {Array<E>} */ ([...container.children]);
}

/**
 * @typedef {object} Frames
 * @property {() => void} request Asks for one drawing in the next animation
 *   frame, however often it is asked.
 * @property {() => void} cancel
 */

/**
 * One call of `draw` per animation frame in which a drawing was asked for.
 *
 * @param {() => void} draw
 * @returns {Frames}
 */
export function frames(draw) {
  /** @type {number | null} */
  let frame = null;
  return {
    request: () => {
      frame ??= requestAnimationFrame(() => {
        frame = null;
        draw();
      });
    },
    cancel: () => {
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
      frame = null;
    },
  };
}
