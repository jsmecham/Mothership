/**
 * The commands of a menu a person can move to: every row but one that is turned
 * off.
 *
 * @param {Element} menu
 */
function commandsOf(menu) {
  return /** @type {HTMLElement[]} */ ([
    ...menu.querySelectorAll(':scope > :is(button, a):not(:disabled, [aria-disabled="true"])'),
  ]);
}

/**
 * Give a menu the keys a menu answers to. The arrow keys move between its
 * commands and wrap at each end, Home and End go to the first and the last, and
 * a letter goes to the next command that begins with it. A menu opens with its
 * first command in focus. Without this a menu is a row of buttons, moved between
 * with Tab.
 *
 * @param {Window & typeof globalThis} [target]
 */
export function enhanceMenus(target = window) {
  const { document } = target;

  document.addEventListener('keydown', (event) => {
    const menu =
      event.target instanceof target.Element ? event.target.closest('.menu[popover]') : null;
    if (!menu || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const commands = commandsOf(menu);
    if (commands.length === 0) {
      return;
    }
    const at = commands.indexOf(/** @type {HTMLElement} */ (document.activeElement));

    /** @type {HTMLElement | undefined} */
    let next;
    if (event.key === 'ArrowDown') {
      next = commands[(at + 1) % commands.length];
    } else if (event.key === 'ArrowUp') {
      next = commands[(at - 1 + commands.length) % commands.length];
    } else if (event.key === 'Home') {
      next = commands[0];
    } else if (event.key === 'End') {
      next = commands.at(-1);
    } else if (event.key.length === 1 && event.key !== ' ') {
      const letter = event.key.toLowerCase();
      const after = [...commands.slice(at + 1), ...commands.slice(0, at + 1)];
      next = after.find((command) => command.textContent?.trim().toLowerCase().startsWith(letter));
    }
    if (!next) {
      return;
    }
    event.preventDefault();
    next.focus();
  });

  // The popover's opening is heard on its way down: it does not bubble.
  document.addEventListener(
    'toggle',
    (event) => {
      const menu = event.target;
      if (!(menu instanceof target.HTMLElement) || !menu.matches('.menu[popover]')) {
        return;
      }
      if (event.newState !== 'open') {
        return;
      }
      commandsOf(menu)[0]?.focus();
    },
    true,
  );
}
