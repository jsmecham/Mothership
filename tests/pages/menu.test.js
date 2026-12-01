import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, forced, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** A phone where motion is reduced, so the menu is in place at once. */
const still = { ...phone, reducedMotion: /** @type {const} */ ('reduce') };

/** Whether the menu is showing. */
const open = (/** @type {import('playwright').Page} */ page) =>
  page.locator('#actions').evaluate((menu) => menu.matches(':popover-open'));

/** The id of the element in focus. */
const focus = (/** @type {import('playwright').Page} */ page) =>
  page.evaluate(() => document.activeElement?.id);

describe('a menu', () => {
  it('comes out beside the button that asked for it, within the window', async () => {
    const { page, problems } = await pages.open('menu', still);
    await page.locator('#open').click();
    expect(await open(page)).toBe(true);
    const button = await box(page, '#open');
    const menu = await box(page, '#actions');
    expect(menu.top).toBeGreaterThanOrEqual(button.bottom);
    expect(menu.top - button.bottom).toBeLessThan(16);
    expect(menu.right).toBeLessThanOrEqual(phone.viewport.width);
    expect(menu.left).toBeGreaterThanOrEqual(0);
    // As wide as its longest command, and no narrower than a menu is.
    expect(menu.width).toBeGreaterThanOrEqual(240);
    expect(menu.width).toBeLessThan(phone.viewport.width - 60);
    expect(problems).toEqual([]);
  });

  it('sets each command on a row as wide as the menu, its symbol before its name', async () => {
    const { page } = await pages.open('menu', still);
    await page.locator('#open').click();
    const menu = await box(page, '#actions');
    const row = await box(page, '#find');
    expect(row.left).toBe(menu.left);
    expect(row.width).toBe(menu.width);
    expect(row.height).toBeGreaterThanOrEqual(44);
    expect(await style(page, '#find', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    const symbol = await box(page, '#find svg');
    expect(symbol.left).toBeGreaterThan(row.left);
    // The name follows the symbol, at the leading side and not the middle.
    const name = await page.locator('#find').evaluate((command) => {
      const words = [...command.childNodes].find((node) => node.textContent?.trim());
      const range = document.createRange();
      range.selectNodeContents(/** @type {Node} */ (words));
      const { left, width } = range.getBoundingClientRect();
      return { left, width };
    });
    expect(name.left).toBeGreaterThan(symbol.right);
    expect(name.left - symbol.right).toBeLessThan(24);
    expect(name.left + name.width / 2).toBeLessThan(row.left + row.width / 2);
    expect(await style(page, '#find svg', 'fill')).toBe(await style(page, '#find', 'color'));
  });

  it('marks the command that destroys, the one in effect and the one turned off', async () => {
    const { page } = await pages.open('menu', still);
    await page.locator('#open').click();
    const color = (/** @type {string} */ id) => style(page, id, 'color');
    expect(await color('#delete')).not.toBe(await color('#find'));
    expect(await color('#off')).not.toBe(await color('#find'));
    const check = (/** @type {string} */ id) =>
      page.locator(id).evaluate((row) => getComputedStyle(row, '::after').content);
    expect(await check('#manual')).toBe('""');
    expect(await check('#due')).toBe('none');
  });

  it('sets one group of commands apart from the next with a rule, and titles a group small', async () => {
    const { page } = await pages.open('menu', still);
    await page.locator('#open').click();
    const rule = await box(page, '#rule');
    expect(rule.top).toBeGreaterThan((await box(page, '#move')).bottom);
    expect(rule.bottom).toBeLessThan((await box(page, '#heading')).top + 1);
    expect(Number.parseFloat(await style(page, '#heading', 'font-size'))).toBeLessThan(
      Number.parseFloat(await style(page, '#manual', 'font-size')),
    );
  });

  it('opens with its first command in focus, and moves between commands with the arrow keys', async () => {
    const { page } = await pages.open('menu', still);
    await page.locator('#open').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => focus(page)).toBe('find');
    await page.keyboard.press('ArrowDown');
    expect(await focus(page)).toBe('move');
    // A command that is turned off is passed over.
    await page.keyboard.press('End');
    expect(await focus(page)).toBe('delete');
    await page.keyboard.press('ArrowUp');
    expect(await focus(page)).toBe('due');
    // The keys wrap at each end.
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowUp');
    expect(await focus(page)).toBe('delete');
    await page.keyboard.press('ArrowDown');
    expect(await focus(page)).toBe('find');
    expect(await style(page, '#find', 'outline-style')).toBe('solid');
  });

  it('goes to the next command that begins with a letter that is typed', async () => {
    const { page } = await pages.open('menu', still);
    await page.locator('#open').click();
    await expect.poll(() => focus(page)).toBe('find');
    await page.keyboard.press('d');
    expect(await focus(page)).toBe('due');
    await page.keyboard.press('d');
    expect(await focus(page)).toBe('delete');
    await page.keyboard.press('m');
    expect(await focus(page)).toBe('move');
  });

  it('goes when a command is chosen, and by Escape, which returns focus to its button', async () => {
    const { page } = await pages.open('menu', still);
    await page.locator('#open').click();
    await page.locator('#move').click();
    expect(await open(page)).toBe(false);

    await page.locator('#open').click();
    await page.keyboard.press('Escape');
    expect(await open(page)).toBe(false);
    expect(await focus(page)).toBe('open');
  });

  it('opens, and is moved through with Tab, without JavaScript', async () => {
    const { page } = await pages.open('menu', { ...still, javaScriptEnabled: false });
    await page.locator('#open').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => open(page)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await focus(page)).toBe('find');
    await page.keyboard.press('Tab');
    expect(await focus(page)).toBe('move');
  });

  it('draws three dots on a button that brings out more and has no label', async () => {
    const { page } = await pages.open('menu', still);
    const dots = await page.locator('#open').evaluate((button) => {
      const dot = getComputedStyle(button, '::before');
      return { content: dot.content, shadows: dot.boxShadow.split('px,').length };
    });
    expect(dots.content).toBe('""');
    expect(dots.shadows).toBeGreaterThanOrEqual(2);
    expect((await box(page, '#open')).width).toBeGreaterThanOrEqual(44);
  });

  it('is set off by an edge under forced colors, its commands unboxed and its dots drawn', async () => {
    const { page } = await pages.open('menu', { ...forced, reducedMotion: 'reduce' });
    const dots = await page
      .locator('#open')
      .evaluate((button) => getComputedStyle(button, '::before').forcedColorAdjust);
    expect(dots).toBe('none');
    expect(await style(page, '#open', 'border-top-style')).toBe('solid');
    await page.locator('#open').click();
    expect(await style(page, '#actions', 'border-top-style')).toBe('solid');
    expect(await style(page, '#find', 'border-top-style')).toBe('none');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'menu')).toEqual([]);
  });
});
