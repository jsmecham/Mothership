import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  box,
  desktop,
  forced,
  overflowing,
  phone,
  startPages,
  style,
  violations,
} from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** Motion reduced, so the popover is in place at once. */
const still = /** @type {const} */ ({ reducedMotion: 'reduce' });

/** An iPad held landscape, with a finger for a pointer. */
const tablet = { viewport: { width: 1180, height: 820 }, hasTouch: true };

/** The least room between a popover and the window's edge. */
const GUTTER = 16;

/**
 * Open the fixture and wait for each popover to know the button that opens it.
 *
 * @param {import('playwright').BrowserContextOptions} options
 */
async function open(options) {
  const opened = await pages.open('anchored-popover', { ...options, ...still });
  await opened.page.waitForFunction(() =>
    [...document.querySelectorAll('anchored-popover')].every(
      (popover) => /** @type {any} */ (popover).anchor,
    ),
  );
  return opened;
}

/**
 * Whether a popover is showing.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
const showing = (page, id) =>
  page.locator(`#${id}`).evaluate((popover) => popover.matches(':popover-open'));

/**
 * Whether a popover has opened below its control.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
const below = (page, id) =>
  page.locator(`#${id}`).evaluate((popover) => popover.matches(':state(below)'));

/**
 * The box of a popover's arrow, which is drawn before its body.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
const arrow = (page, id) =>
  page.locator(`#${id}`).evaluate((popover) => {
    const own = popover.getBoundingClientRect();
    const drawn = getComputedStyle(popover, '::before');
    const left = own.left + Number.parseFloat(drawn.left);
    const top = own.top + Number.parseFloat(drawn.top);
    const width = Number.parseFloat(drawn.width);
    const height = Number.parseFloat(drawn.height);
    return { left, top, width, height, middle: left + width / 2, bottom: top + height };
  });

/**
 * That a popover stands inside the window, clear of its control on one side of
 * it, with its arrow between them at the control's middle where the popover's
 * edge leaves room for it there.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 * @param {string} control
 */
async function expectPlaced(page, id, control) {
  const viewport = /** @type {{ width: number, height: number }} */ (page.viewportSize());
  const panel = await box(page, `#${id}`);
  const opener = await box(page, control);
  expect(panel.left).toBeGreaterThanOrEqual(GUTTER - 0.5);
  expect(panel.top).toBeGreaterThanOrEqual(GUTTER - 0.5);
  expect(panel.right).toBeLessThanOrEqual(viewport.width - GUTTER + 0.5);
  expect(panel.bottom).toBeLessThanOrEqual(viewport.height - GUTTER + 0.5);
  const isBelow = panel.top >= opener.bottom;
  expect(isBelow || panel.bottom <= opener.top).toBe(true);
  // The arrow is placed in the frame after the popover says it has opened.
  const middle = opener.left + opener.width / 2;
  const clear = Math.min(Math.max(middle, panel.left + 20), panel.right - 20);
  await expect
    .poll(async () => ({
      below: await below(page, id),
      near: Math.abs((await arrow(page, id)).middle - clear) < 2,
    }))
    .toEqual({ below: isBelow, near: true });
  const point = await arrow(page, id);
  // The arrow lies between the two, touching the popover.
  if (isBelow) {
    expect(Math.abs(point.bottom - panel.top)).toBeLessThan(1);
    expect(point.top).toBeGreaterThanOrEqual(opener.bottom - 0.5);
  } else {
    expect(Math.abs(point.top - panel.bottom)).toBeLessThan(1);
    expect(point.bottom).toBeLessThanOrEqual(opener.top + 0.5);
  }
  return { panel, opener, point };
}

describe('an anchored popover', () => {
  for (const [name, size] of /** @type {const} */ ([
    ['a phone', phone],
    ['an iPad', tablet],
  ])) {
    it(`opens beneath its control on ${name}, its arrow at the control and its title focused`, async () => {
      const { page, problems } = await open(size);
      const control = page.locator('#end');
      await expect.poll(() => control.getAttribute('aria-expanded')).toBe('false');
      expect(await control.getAttribute('aria-controls')).toBe('details');
      expect(await control.getAttribute('aria-haspopup')).toBe('dialog');
      const behind = await box(page, '#behind');

      await control.tap();
      expect(await showing(page, 'details')).toBe(true);
      await expect.poll(() => control.getAttribute('aria-expanded')).toBe('true');
      await expect
        .poll(() => page.evaluate(() => document.activeElement?.id))
        .toBe('details-title');
      await expectPlaced(page, 'details', '#end');
      expect(await below(page, 'details')).toBe(true);
      // The page behind it moves nothing.
      expect(await box(page, '#behind')).toEqual(behind);
      expect(await page.getByRole('dialog', { name: 'List Details' }).count()).toBe(1);
      expect(problems).toEqual([]);
      expect(await violations(page, { part: true })).toEqual([]);
    });
  }

  it('keeps its arrow clear of its own corner where its control is at the window’s edge', async () => {
    const { page } = await open(phone);
    // A small control hard against the window's leading edge.
    await page.evaluate(() => {
      const control = document.createElement('button');
      control.id = 'edge';
      control.textContent = '·';
      Object.assign(control.style, { position: 'fixed', top: '300px', left: '0', width: '8px' });
      document.body.append(control);
      const popover = /** @type {any} */ (document.getElementById('list'));
      popover.anchor = control;
    });
    await page.locator('#edge').tap();
    const { panel, opener, point } = await expectPlaced(page, 'list', '#edge');
    expect(opener.left + opener.width / 2).toBeLessThan(panel.left + 20);
    expect(Math.abs(point.middle - (panel.left + 20))).toBeLessThan(2);
  });

  /**
   * Hold the Summary button fixed at a place in the window.
   *
   * @param {import('playwright').Page} page
   * @param {Record<string, string>} place
   */
  const pin = (page, place) =>
    page.evaluate((place) => {
      const control = /** @type {HTMLElement} */ (document.getElementById('below'));
      Object.assign(control.style, { position: 'fixed', left: '120px', ...place });
    }, place);

  it('opens above its control on the side it names', async () => {
    const { page } = await open(phone);
    await pin(page, { bottom: '24px' });
    await page.locator('#below').tap();
    await expectPlaced(page, 'summary', '#below');
    expect(await below(page, 'summary')).toBe(false);
  });

  it('scrolls its body where the window is too short for it, and stays inside the window', async () => {
    const { page } = await open({ ...phone, viewport: { width: 390, height: 420 } });
    await pin(page, { bottom: '24px' });
    await page.locator('#below').tap();
    await expectPlaced(page, 'summary', '#below');
    const body = page.locator('#summary-body');
    expect(await body.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
      true,
    );
    expect(await style(page, '#summary-body', 'overflow-y')).toBe('auto');
  });

  it('goes by Escape, giving the focus back to its control, and by a tap outside it', async () => {
    const { page } = await open(phone);
    const control = page.locator('#end');
    await control.focus();
    await page.keyboard.press('Enter');
    expect(await showing(page, 'details')).toBe(true);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('details-title');
    // A control within it stays at work.
    await page.locator('#completed').tap();
    expect(await showing(page, 'details')).toBe(true);

    await page.keyboard.press('Escape');
    expect(await showing(page, 'details')).toBe(false);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('end');
    await expect.poll(() => control.getAttribute('aria-expanded')).toBe('false');
    await expect.poll(() => page.locator('#details').isVisible()).toBe(false);

    await control.tap();
    expect(await showing(page, 'details')).toBe(true);
    await page.touchscreen.tap(200, 500);
    expect(await showing(page, 'details')).toBe(false);
    await expect.poll(() => control.getAttribute('aria-expanded')).toBe('false');
  });

  it('gives its control up when it is given another', async () => {
    const { page } = await open(phone);
    await page.evaluate(() => {
      const popover = /** @type {any} */ (document.getElementById('details'));
      popover.anchor = document.querySelector('#start');
    });
    const before = page.locator('#end');
    expect(await before.getAttribute('aria-controls')).toBeNull();
    expect(await before.getAttribute('aria-expanded')).toBeNull();
    expect(await page.locator('#start').getAttribute('aria-controls')).toBe('details');
  });

  it('takes back what it gave its control as it leaves the page, and gives it again as it returns', async () => {
    const { page } = await open(phone);
    const control = page.locator('#end');
    const named = () =>
      control.evaluate((button) => ({
        controls: button.getAttribute('aria-controls'),
        popup: button.getAttribute('aria-haspopup'),
        anchor: button.style.getPropertyValue('anchor-name'),
      }));
    const given = await named();
    expect(given.controls).toBe('details');
    const popover = await page.locator('#details').elementHandle();
    await popover?.evaluate((element) => element.remove());
    expect(await named()).toEqual({ controls: null, popup: null, anchor: '' });
    await popover?.evaluate((element) => document.body.append(element));
    expect(await named()).toEqual(given);
  });

  it('takes the control a page gave it before it was defined', async () => {
    const { page } = await open(phone);
    const controls = await page.evaluate(() => {
      const control = /** @type {HTMLElement} */ (document.querySelector('#below'));
      const popover = /** @type {any} */ (document.createElement('late-popover'));
      popover.anchor = control;
      document.body.append(popover);
      const defined = /** @type {any} */ (customElements.get('anchored-popover'));
      defined.define.call(class extends defined {}, 'late-popover');
      return control.getAttribute('aria-controls') === popover.id;
    });
    expect(controls).toBe(true);
  });

  it('grows from its place as it opens, and holds still where motion is reduced', async () => {
    const moving = await pages.open('anchored-popover', phone);
    await moving.page.locator('#end').tap();
    expect(await style(moving.page, '#details', 'transition-property')).toContain('scale');
    const { page } = await open(phone);
    await page.locator('#end').tap();
    expect(await style(page, '#details', 'transition-property')).not.toContain('scale');
  });

  it('opens and closes without JavaScript', async () => {
    const { page } = await pages.open('anchored-popover', {
      ...desktop,
      ...still,
      javaScriptEnabled: false,
    });
    await page.locator('#end').click();
    expect(await showing(page, 'details')).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => showing(page, 'details')).toBe(false);
  });

  it('keeps an edge and its arrow under forced colors', async () => {
    const { page } = await open(forced);
    await page.locator('#end').tap();
    expect(await style(page, '#details', 'border-top-style')).toBe('solid');
    const drawn = await page
      .locator('#details')
      .evaluate((popover) => getComputedStyle(popover, '::before').backgroundColor);
    expect(drawn).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'anchored-popover')).toEqual([]);
  });
});
