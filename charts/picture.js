// A chart's picture: the SVG with its name and its description, made once
// inside the element, and the status element the crosshair is read into.
import { set, svg } from './svg.js';

/**
 * @typedef {object} Picture
 * @property {string} id Unique in the document; the ids inside the picture
 *   start with it.
 * @property {SVGSVGElement} svg
 * @property {SVGTitleElement} title
 * @property {SVGDescElement} description
 * @property {Element} status The page's own `[role="status"]` child of the
 *   element, or one made for it, never seen.
 */

let pictures = 0;

/**
 * Makes the picture as the element's first child: an image a person can
 * focus, named by its title and described by its description, with a status
 * element after it unless the page brought its own.
 *
 * @param {HTMLElement} host
 * @param {string} kind
 * @returns {Picture}
 */
export function picture(host, kind) {
  pictures += 1;
  const id = `${kind}-${pictures}`;
  const root = svg('svg', 'chart');
  set(root, 'role', 'img');
  set(root, 'tabindex', 0);
  set(root, 'aria-labelledby', `${id}-title`);
  set(root, 'aria-describedby', `${id}-description`);
  const title = svg('title');
  title.id = `${id}-title`;
  const description = svg('desc');
  description.id = `${id}-description`;
  root.append(title, description);
  let status = host.querySelector(':scope > [role="status"]');
  host.prepend(root);
  if (!status) {
    status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.setAttribute('class', 'chart-status');
    root.after(status);
  }
  return { id, svg: root, title, description, status };
}
