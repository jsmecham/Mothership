/** How far, as a share of its height, a sheet must travel to dismiss on release. */
const DISMISS_DISTANCE = 0.3;
/** A flick this fast, in pixels per millisecond, dismisses at any distance. */
const DISMISS_VELOCITY = 0.5;

/** Sheets whose exit is under way, so a second request does not restart it. */
const leaving = new WeakSet();
/** The detent each resized sheet opened at, which it returns to once closed. */
const openedAt = new WeakMap();

/**
 * Enhance every `dialog.sheet` under `target`: leave with the motion it arrived
 * with, dismiss by swipe when presented from the bottom edge, resize between
 * its detents when it carries a grabber, close on a tap outside where
 * `closedby` is not built in, stay above the on-screen keyboard, and take Tab
 * from the title it opened on to its first control. Listeners are delegated, so
 * sheets added or replaced later behave the same.
 *
 * @param {Document} [target]
 */
export function enhanceSheets(target = document) {
  target.addEventListener('touchstart', (event) => beginDrag(event), { passive: true });
  target.addEventListener('click', (event) => closeFromBackdrop(event));
  target.addEventListener('click', (event) => cycleDetent(event));
  target.addEventListener('keydown', (event) => tabFromTitle(event));
  target.defaultView?.visualViewport?.addEventListener('resize', () => avoidKeyboard(target));

  // Every way a sheet closes passes through its exit. Neither event bubbles, so
  // both are caught on the way down.
  target.addEventListener('command', (event) => leaveOnCommand(event), true);
  target.addEventListener('cancel', (event) => leaveOnCancel(event), true);
  target.addEventListener('submit', (event) => leaveOnSubmit(event));
}

/**
 * @param {EventTarget | null} target
 * @returns {HTMLDialogElement | null}
 */
function sheetFor(target) {
  const sheet = target instanceof Element ? target.closest('dialog.sheet') : null;
  return sheet instanceof HTMLDialogElement && sheet.matches(':modal') ? sheet : null;
}

/** What a sheet's controls can be, before each is checked for Tab's order. */
const CONTROLS = 'a[href], button, input, select, textarea, summary, [contenteditable], [tabindex]';

/**
 * A sheet opens on its title, which is not in Tab's order, and Tab moves on
 * from it to the next control after it. A sheet's toolbar puts Cancel before
 * the title, so Tab from the title goes to the sheet's first control instead,
 * and a sheet's way out is the first place Tab reaches. Shift+Tab is left to
 * the browser.
 *
 * @param {Event} event
 */
function tabFromTitle(event) {
  if (!(event instanceof KeyboardEvent) || event.key !== 'Tab' || event.shiftKey) return;
  const title = event.target;
  const sheet = sheetFor(title);
  if (!sheet || !(title instanceof HTMLElement) || title.tabIndex >= 0) return;

  const first = [...sheet.querySelectorAll(CONTROLS)].find(
    (control) =>
      control instanceof HTMLElement &&
      control.tabIndex >= 0 &&
      !control.matches(':disabled') &&
      control.checkVisibility({ visibilityProperty: true }),
  );
  if (!(first instanceof HTMLElement)) return;
  if (!(first.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING)) return;

  event.preventDefault();
  first.focus();
}

/**
 * Play a sheet's exit, then close it. A closing dialog leaves the top layer at
 * once unless the engine can transition `overlay`, so the sheet is held open in
 * its leaving pose until the transition ends.
 *
 * @param {HTMLDialogElement} sheet
 * @param {string} [returnValue]
 */
async function leave(sheet, returnValue) {
  if (leaving.has(sheet) || !sheet.open) return;
  leaving.add(sheet);

  sheet.removeAttribute('data-dragging');
  sheet.toggleAttribute('data-leaving', true);
  // Reading a computed value starts the transitions the attribute sets off.
  void getComputedStyle(sheet).opacity;
  await Promise.allSettled(sheet.getAnimations().map((animation) => animation.finished));

  sheet.close(returnValue);
  sheet.removeAttribute('data-leaving');
  sheet.style.removeProperty('--sheet-offset');
  sheet.style.removeProperty('--sheet-size');
  if (openedAt.has(sheet)) rest(sheet, openedAt.get(sheet));
  leaving.delete(sheet);
}

/**
 * A sheet resizes when it declares a detent and carries a grabber. A sheet
 * with a detent and no grabber rests at that one height.
 *
 * @param {HTMLDialogElement} sheet
 * @returns {HTMLElement | null}
 */
function grabberOf(sheet) {
  const grabber = sheet.dataset.detent ? sheet.querySelector(':scope > .grabber') : null;
  return grabber instanceof HTMLElement ? grabber : null;
}

/**
 * Rest a sheet at a detent, and tell assistive technology through its grabber.
 *
 * @param {HTMLDialogElement} sheet
 * @param {string} detent
 */
function rest(sheet, detent) {
  if (!openedAt.has(sheet)) openedAt.set(sheet, sheet.dataset.detent);
  sheet.dataset.detent = detent;
  grabberOf(sheet)?.setAttribute('aria-expanded', String(detent === 'large'));
}

/**
 * A tap on the grabber, or its activation by keyboard or VoiceOver, moves the
 * sheet to its other detent.
 *
 * @param {Event} event
 */
function cycleDetent(event) {
  const grabber = event.target instanceof Element ? event.target.closest('.grabber') : null;
  const sheet = sheetFor(grabber);
  if (!sheet || grabberOf(sheet) !== grabber) return;
  rest(sheet, sheet.dataset.detent === 'large' ? 'medium' : 'large');
}

/** @param {Event} event */
function leaveOnCommand(event) {
  const sheet = sheetFor(event.target);
  if (!sheet || event.target !== sheet) return;
  if (!('command' in event) || event.command !== 'close') return;
  event.preventDefault();
  void leave(sheet);
}

/**
 * A request to dismiss a sheet arrives as the platform's `cancel` event, which
 * a page may prevent to keep the sheet open. Listeners the page put on the sheet
 * run first; this one is added last, and plays the exit only if none objected.
 *
 * @param {Event} event
 */
function leaveOnCancel(event) {
  const sheet = sheetFor(event.target);
  if (!sheet || event.target !== sheet) return;
  sheet.addEventListener(
    'cancel',
    (last) => {
      if (last.defaultPrevented) return;
      last.preventDefault();
      void leave(sheet);
    },
    { once: true },
  );
}

/**
 * Ask a sheet to dismiss itself, as Escape does, so the page has its say.
 * Report whether the sheet is leaving.
 *
 * @param {HTMLDialogElement} sheet
 * @returns {boolean}
 */
function dismiss(sheet) {
  if (typeof sheet.requestClose === 'function') {
    sheet.requestClose();
  } else if (sheet.dispatchEvent(new Event('cancel', { cancelable: true }))) {
    void leave(sheet);
  }
  return leaving.has(sheet) || !sheet.open;
}

/** @param {Event} event */
function leaveOnSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !(event instanceof SubmitEvent)) return;
  if (event.defaultPrevented) return;

  const method = event.submitter?.getAttribute('formmethod') ?? form.getAttribute('method');
  const sheet = sheetFor(form);
  if (!sheet || method?.toLowerCase() !== 'dialog') return;

  event.preventDefault();
  void leave(sheet, event.submitter?.getAttribute('value') ?? undefined);
}

/** @param {TouchEvent} event */
function beginDrag(event) {
  const sheet = sheetFor(event.target);
  if (!sheet || event.touches.length !== 1) return;
  // Only a sheet presented from the bottom edge moves with the finger; the
  // stylesheet says when that is.
  if (getComputedStyle(sheet).getPropertyValue('--sheet-edge').trim() !== 'bottom') return;

  const resizable = grabberOf(sheet) !== null;
  // The grabber and the sheet's bar are its handle. A drag that starts there
  // moves the sheet; a drag that starts on its content scrolls the content.
  const part = event.target instanceof Element ? event.target.closest('.grabber, .toolbar') : null;
  const handle = part !== null && part.parentElement === sheet;
  const startY = event.touches[0].clientY;
  const startScroll = sheet.scrollTop;
  let lastY = startY;
  let lastTime = event.timeStamp;
  let velocity = 0;
  let dragging = false;
  let startHeight = 0;
  let medium = 0;
  let large = 0;
  const controller = new AbortController();

  sheet.addEventListener(
    'touchmove',
    (move) => {
      const y = move.touches[0].clientY;
      const offset = y - startY;

      if (!dragging) {
        // A medium sheet grows only when its handle is dragged upward. Content
        // pulled down from its top lowers the sheet; any other drag over content
        // is a scroll.
        const grows = resizable && handle && sheet.dataset.detent === 'medium' && offset < 0;
        const atTop = startScroll === 0 && sheet.scrollTop === 0;
        const lowers = offset > 0 && (handle || atTop);
        if (!grows && !lowers) return;

        dragging = true;
        sheet.toggleAttribute('data-dragging', true);
        if (resizable) ({ startHeight, medium, large } = measureDetents(sheet));
      }

      move.preventDefault();
      velocity = (y - lastY) / Math.max(1, move.timeStamp - lastTime);
      lastY = y;
      lastTime = move.timeStamp;

      if (resizable) {
        // The sheet shrinks as far as medium; past that it slides away.
        const height = startHeight - offset;
        sheet.style.setProperty('--sheet-size', `${Math.min(large, Math.max(medium, height))}px`);
        sheet.style.setProperty('--sheet-offset', `${Math.max(0, medium - height)}px`);
      } else {
        sheet.style.setProperty('--sheet-offset', `${Math.max(0, offset)}px`);
      }
    },
    { passive: false, signal: controller.signal },
  );

  const end = () => {
    controller.abort();
    if (!dragging) return;

    const box = sheet.getBoundingClientRect();
    const height = resizable ? startHeight - (lastY - startY) : box.height;
    const lowered = resizable ? Math.max(0, medium - height) : lastY - startY;
    const restingHeight = resizable ? medium : box.height;
    const flicked = velocity > DISMISS_VELOCITY && (!resizable || height <= medium);

    // The sheet leaves from where the finger let go, unless the page keeps it.
    if ((lowered / restingHeight > DISMISS_DISTANCE || flicked) && dismiss(sheet)) return;

    sheet.removeAttribute('data-dragging');
    sheet.style.removeProperty('--sheet-offset');
    sheet.style.removeProperty('--sheet-size');
    if (resizable) {
      const nearerLarge = height > (medium + large) / 2;
      const flung = Math.abs(velocity) > DISMISS_VELOCITY;
      rest(sheet, (flung ? velocity < 0 : nearerLarge) ? 'large' : 'medium');
    }
  };
  sheet.addEventListener('touchend', end, { signal: controller.signal });
  sheet.addEventListener('touchcancel', end, { signal: controller.signal });
}

/**
 * Measure a resizable sheet's current height and the height of each detent.
 * The sheet is not transitioning while it is dragged, so each reading is the
 * detent's own height and nothing is painted in between.
 *
 * @param {HTMLDialogElement} sheet
 */
function measureDetents(sheet) {
  const detent = sheet.dataset.detent;
  const startHeight = sheet.getBoundingClientRect().height;
  sheet.dataset.detent = 'medium';
  const medium = sheet.getBoundingClientRect().height;
  sheet.dataset.detent = 'large';
  const large = sheet.getBoundingClientRect().height;
  sheet.dataset.detent = detent;
  return { startHeight, medium, large };
}

/**
 * Stand in for `closedby="any"` where the attribute is not built in.
 *
 * @param {Event} event
 */
function closeFromBackdrop(event) {
  const sheet = event.target;
  if (!(sheet instanceof HTMLDialogElement) || !(event instanceof MouseEvent)) return;
  if (!sheet.matches('dialog.sheet:modal[closedby="any"]') || 'closedBy' in sheet) return;

  const box = sheet.getBoundingClientRect();
  const inside =
    event.clientX >= box.left &&
    event.clientX <= box.right &&
    event.clientY >= box.top &&
    event.clientY <= box.bottom;
  if (!inside) dismiss(sheet);
}

/** @param {Document} root */
function avoidKeyboard(root) {
  const view = root.defaultView;
  const viewport = view?.visualViewport;
  if (!view || !viewport) return;

  const covered = Math.max(0, view.innerHeight - viewport.height - viewport.offsetTop);
  for (const sheet of root.querySelectorAll('dialog.sheet:modal')) {
    if (sheet instanceof HTMLElement) {
      sheet.style.setProperty('--sheet-keyboard', `${covered}px`);
    }
  }
}
