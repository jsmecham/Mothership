import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  desktop,
  drag,
  illegibleOverAnyPage,
  overflowing,
  phone,
  startPages,
} from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * A phone and a desktop where motion is reduced, so a sheet arrives and leaves
 * in a third of the time. Most tests check where a sheet ends up and not how it
 * travels; those that check its travel open the fixture as it comes.
 */
const still = { ...phone, reducedMotion: /** @type {const} */ ('reduce') };
const stillDesktop = { ...desktop, reducedMotion: /** @type {const} */ ('reduce') };

/**
 * @param {import('playwright').Page} page
 * @param {string} id
 */
function read(page, id) {
  return page.evaluate((id) => {
    const sheet = /** @type {HTMLDialogElement} */ (document.getElementById(id));
    const grabber = sheet.querySelector(':scope > .grabber');
    const box = sheet.getBoundingClientRect();
    return {
      open: sheet.open,
      leaving: sheet.hasAttribute('data-leaving'),
      detent: sheet.dataset.detent ?? null,
      returnValue: sheet.returnValue,
      top: Math.round(box.top),
      height: Math.round(box.height),
      focus: document.activeElement?.id ?? null,
      grabber: grabber ? getComputedStyle(grabber).display : null,
      expanded: grabber?.getAttribute('aria-expanded') ?? null,
    };
  }, id);
}

/**
 * Where a sheet's sides and bottom sit, how its corners are rounded, and
 * whether its surface hides the page beneath it.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
function frame(page, id) {
  return page.evaluate((id) => {
    const sheet = /** @type {HTMLDialogElement} */ (document.getElementById(id));
    const box = sheet.getBoundingClientRect();
    const style = getComputedStyle(sheet);
    const alpha = style.backgroundColor.match(/\/\s*([\d.]+)\)$|rgba\(.*,\s*([\d.]+)\)$/);
    return {
      left: Math.round(box.left),
      right: Math.round(box.right),
      bottom: Math.round(box.bottom),
      corners: [
        style.borderStartStartRadius,
        style.borderStartEndRadius,
        style.borderEndStartRadius,
        style.borderEndEndRadius,
      ],
      opaque: alpha === null && style.backdropFilter === 'none',
    };
  }, id);
}

/**
 * Wait until a sheet has stopped moving.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
async function settle(page, id) {
  await page.waitForFunction((id) => {
    const sheet = /** @type {HTMLDialogElement} */ (document.getElementById(id));
    return !sheet.hasAttribute('data-leaving') && sheet.getAnimations().length === 0;
  }, id);
}

/**
 * @param {import('playwright').Page} page
 * @param {string} id
 * @param {string} button
 */
async function present(page, id, button) {
  await page.getByRole('button', { name: button }).click();
  await page.waitForFunction((id) => document.getElementById(id)?.matches(':modal'), id);
  await settle(page, id);
}

/**
 * How the scroll edge effect of a sheet's toolbar is drawn.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
function edge(page, id) {
  return page.evaluate((id) => {
    const toolbar = /** @type {Element} */ (document.querySelector(`#${id} > .toolbar`));
    const style = getComputedStyle(toolbar, '::before');
    return {
      opacity: Number(style.opacity),
      blurred: style.backdropFilter !== 'none',
      faded: style.maskImage !== 'none',
      line: Number.parseFloat(style.borderBlockEndWidth),
    };
  }, id);
}

/**
 * @param {import('playwright').Page} page
 * @param {string} id
 */
async function scrollSheet(page, id) {
  await page.evaluate((id) => {
    document.getElementById(id)?.scrollTo({ top: 100, behavior: 'instant' });
  }, id);
  await page.waitForTimeout(100);
}

describe("a sheet's toolbar", () => {
  it('blurs and fades content only once it has scrolled beneath it', async () => {
    const { page } = await pages.open('sheet', still);
    await present(page, 'resizable', 'Open Resizable');
    expect((await edge(page, 'resizable')).opacity).toBe(0);

    await scrollSheet(page, 'resizable');
    expect(await edge(page, 'resizable')).toEqual({
      opacity: 1,
      blurred: true,
      faded: true,
      line: 0,
    });
  });

  it('draws nothing over a sheet too short to scroll, though the page has scrolled', async () => {
    const { page } = await pages.open('sheet', still);
    await page.evaluate(() => {
      document.body.style.minBlockSize = '300vh';
      scrollTo({ top: 200, behavior: 'instant' });
      /** @type {HTMLDialogElement} */ (document.getElementById('fixed')).showModal();
    });
    await settle(page, 'fixed');
    expect((await edge(page, 'fixed')).opacity).toBe(0);
  });

  it('is solid with a line beneath it under increased contrast', async () => {
    const { page } = await pages.open('sheet', { ...still, contrast: 'more' });
    await present(page, 'resizable', 'Open Resizable');
    await scrollSheet(page, 'resizable');
    expect(await edge(page, 'resizable')).toEqual({
      opacity: 1,
      blurred: false,
      faded: false,
      line: 1,
    });
  });
});

describe('a sheet', () => {
  it('opens from an invoker command and focuses its title', async () => {
    const { page, problems } = await pages.open('sheet', still);
    await present(page, 'fixed', 'Open Fixed');

    expect(await read(page, 'fixed')).toMatchObject({ open: true, focus: 'fixed-title' });
    expect(problems).toEqual([]);
  });

  it('rises from the bottom edge on a phone and sits in the center on a desktop', async () => {
    const compact = await pages.open('sheet', still);
    await present(compact.page, 'fixed', 'Open Fixed');
    const low = await read(compact.page, 'fixed');
    expect(low.top + low.height).toBeGreaterThan(phone.viewport.height - 40);

    const regular = await pages.open('sheet', stillDesktop);
    await present(regular.page, 'fixed', 'Open Fixed');
    const centered = await read(regular.page, 'fixed');
    const gapBelow = desktop.viewport.height - centered.top - centered.height;
    expect(Math.abs(centered.top - gapBelow)).toBeLessThan(2);
  });

  it.each([
    ['its Cancel button', 'cancel'],
    ['its primary button', 'join'],
    ['Return in a field', 'return'],
    ['Escape', 'escape'],
    ['a tap outside', 'outside'],
  ])('plays its exit before closing by %s', async (_name, how) => {
    // Once at full length, by the button most people leave with.
    const { page, problems } = await pages.open('sheet', how === 'cancel' ? phone : still);
    await present(page, 'fixed', 'Open Fixed');

    if (how === 'cancel') {
      await page.getByRole('button', { name: 'Cancel' }).click();
    }
    if (how === 'join') {
      await page.getByRole('button', { name: 'Join' }).click();
    }
    if (how === 'return') {
      await page.locator('#name').press('Enter');
    }
    if (how === 'escape') {
      await page.keyboard.press('Escape');
    }
    if (how === 'outside') {
      await page.mouse.click(195, 100);
    }

    // The sheet is still open while it leaves, and closed once it has left.
    expect(await read(page, 'fixed')).toMatchObject({ open: true, leaving: true });
    await settle(page, 'fixed');
    const closed = await read(page, 'fixed');
    expect(closed).toMatchObject({ open: false, leaving: false });
    expect(closed.returnValue).toBe(how === 'join' || how === 'return' ? 'joined' : '');
    expect(problems).toEqual([]);
  });

  it('springs back from a short swipe and leaves from a long one', async () => {
    const { page } = await pages.open('sheet');
    await present(page, 'fixed', 'Open Fixed');
    const rest = await read(page, 'fixed');
    const handle = { x: 195, y: rest.top + 28 };

    const short = await drag(page, handle, 40);
    expect((await read(page, 'fixed')).top).toBe(rest.top + 40);
    await short.release();
    await settle(page, 'fixed');
    expect(await read(page, 'fixed')).toMatchObject({ open: true, top: rest.top });

    const long = await drag(page, handle, 200);
    await long.release();
    await settle(page, 'fixed');
    expect(await read(page, 'fixed')).toMatchObject({ open: false });
  });

  it('shows a grabber only where it can resize', async () => {
    const compact = await pages.open('sheet', still);
    await present(compact.page, 'resizable', 'Open Resizable');
    expect(await read(compact.page, 'resizable')).toMatchObject({ grabber: 'block' });

    const regular = await pages.open('sheet', stillDesktop);
    await present(regular.page, 'resizable', 'Open Resizable');
    expect(await read(regular.page, 'resizable')).toMatchObject({ grabber: 'none' });

    const scriptless = await pages.open('sheet', { ...phone, javaScriptEnabled: false });
    await scriptless.page.getByRole('button', { name: 'Open Resizable' }).click();
    const display = await scriptless.page.locator('#resizable > .grabber').evaluate((grabber) => {
      return getComputedStyle(grabber).display;
    });
    expect(display).toBe('none');
  });

  it('moves between its detents by its grabber, by pointer or keyboard', async () => {
    const { page, problems } = await pages.open('sheet', still);
    await present(page, 'resizable', 'Open Resizable');
    const medium = await read(page, 'resizable');
    expect(medium).toMatchObject({ detent: 'medium', expanded: 'false' });
    expect(medium.height).toBe(phone.viewport.height / 2);

    await page.getByRole('button', { name: 'Resize' }).click();
    await settle(page, 'resizable');
    const large = await read(page, 'resizable');
    expect(large).toMatchObject({ detent: 'large', expanded: 'true' });
    expect(large.height).toBeGreaterThan(medium.height + 200);

    await page.getByRole('button', { name: 'Resize' }).press('Enter');
    await settle(page, 'resizable');
    expect(await read(page, 'resizable')).toMatchObject({
      detent: 'medium',
      height: medium.height,
    });
    expect(problems).toEqual([]);
  });

  it('floats clear of the screen below full height and meets its sides and bottom at full height', async () => {
    const { page, problems } = await pages.open('sheet', still);
    await present(page, 'resizable', 'Open Resizable');
    const { width, height } = phone.viewport;

    expect(await frame(page, 'resizable')).toEqual({
      left: 8,
      right: width - 8,
      bottom: height - 8,
      corners: ['32px', '32px', '32px', '32px'],
      opaque: false,
    });

    await page.getByRole('button', { name: 'Resize' }).click();
    await settle(page, 'resizable');
    expect(await frame(page, 'resizable')).toEqual({
      left: 0,
      right: width,
      bottom: height,
      corners: ['32px', '32px', '0px', '0px'],
      opaque: true,
    });
    expect(problems).toEqual([]);
  });

  it.each([
    ['without a safe area', { top: 0, bottom: 0 }, 8],
    ['beneath a safe area', { top: 59, bottom: 34 }, 59],
  ])('stops at its full height over the page toolbar, %s', async (_name, insets, top) => {
    const { page } = await pages.open('sheet', still);
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await present(page, 'resizable', 'Open Resizable');
    await page.getByRole('button', { name: 'Resize' }).click();
    await settle(page, 'resizable');

    expect((await read(page, 'resizable')).top).toBe(top);
    // Not one point of the page's toolbar controls shows above the sheet.
    const covered = await page.evaluate(() => {
      const edit = /** @type {HTMLElement} */ (document.getElementById('edit'));
      const box = edit.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 1);
      return hit?.closest('dialog')?.id ?? null;
    });
    expect(covered).toBe('resizable');
  });

  it('rests its floating bottom over the home indicator and lifts above a keyboard', async () => {
    const { page } = await pages.open('sheet', still);
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } });
    await present(page, 'resizable', 'Open Resizable');
    const { height } = phone.viewport;

    // Inset from the screen's edge, its content clears the indicator it sits over.
    expect(await frame(page, 'resizable')).toMatchObject({ bottom: height - 8 });
    const clearance = () =>
      page
        .locator('#resizable')
        .evaluate((sheet) =>
          Math.round(Number.parseFloat(getComputedStyle(sheet).paddingBlockEnd)),
        );
    expect(await clearance()).toBe(26);

    await page.locator('#resizable').evaluate((sheet) => {
      sheet.style.setProperty('--sheet-keyboard', '300px');
    });
    await settle(page, 'resizable');
    expect(await frame(page, 'resizable')).toMatchObject({ bottom: height - 300 - 8 });
    expect(await clearance()).toBe(0);

    await page.getByRole('button', { name: 'Resize' }).click();
    await settle(page, 'resizable');
    expect(await frame(page, 'resizable')).toMatchObject({ bottom: height - 300 });
  });

  it('resizes under a drag, leaves when dragged past medium, and reopens at medium', async () => {
    const { page } = await pages.open('sheet', still);
    await present(page, 'resizable', 'Open Resizable');
    const medium = await read(page, 'resizable');
    const handle = (/** @type {{ top: number }} */ at) => ({ x: 195, y: at.top + 10 });

    const up = await drag(page, handle(medium), -250);
    expect((await read(page, 'resizable')).height).toBe(medium.height + 250);
    await up.release();
    await settle(page, 'resizable');
    const large = await read(page, 'resizable');
    expect(large).toMatchObject({ detent: 'large', expanded: 'true' });

    const down = await drag(page, handle(large), 280);
    await down.release();
    await settle(page, 'resizable');
    expect(await read(page, 'resizable')).toMatchObject({
      detent: 'medium',
      height: medium.height,
    });

    await page.getByRole('button', { name: 'Resize' }).click();
    await settle(page, 'resizable');
    const away = await drag(page, handle(await read(page, 'resizable')), 620);
    await away.release();
    await settle(page, 'resizable');
    expect(await read(page, 'resizable')).toMatchObject({ open: false });

    await present(page, 'resizable', 'Open Resizable');
    expect(await read(page, 'resizable')).toMatchObject({ detent: 'medium', expanded: 'false' });
  });

  it.each([
    ['Escape', 'escape'],
    ['a tap outside', 'outside'],
    ['a Cancel button that requests the close', 'cancel'],
    ['a swipe', 'swipe'],
  ])('stays open when the page prevents its dismissal by %s', async (_name, how) => {
    const { page, problems } = await pages.open('sheet', still);
    await present(page, 'fixed', 'Open Fixed');
    await page.locator('#fixed').evaluate((sheet) => {
      sheet.addEventListener('cancel', (event) => event.preventDefault());
    });
    const rest = await read(page, 'fixed');

    if (how === 'escape') {
      await page.keyboard.press('Escape');
    }
    if (how === 'outside') {
      await page.mouse.click(195, 100);
    }
    if (how === 'cancel') {
      await page.getByRole('button', { name: 'Cancel' }).click();
    }
    if (how === 'swipe') {
      const swipe = await drag(page, { x: 195, y: rest.top + 28 }, 200);
      await swipe.release();
    }

    await settle(page, 'fixed');
    expect(await read(page, 'fixed')).toMatchObject({ open: true, leaving: false, top: rest.top });
    expect(problems).toEqual([]);
  });

  it('closes by its own form even when the page prevents dismissal', async () => {
    const { page } = await pages.open('sheet', still);
    await present(page, 'fixed', 'Open Fixed');
    await page.locator('#fixed').evaluate((sheet) => {
      sheet.addEventListener('cancel', (event) => event.preventDefault());
    });

    await page.getByRole('button', { name: 'Join' }).click();
    await settle(page, 'fixed');
    expect(await read(page, 'fixed')).toMatchObject({ open: false, returnValue: 'joined' });
  });

  it('scrolls its content in place instead of growing', async () => {
    const { page } = await pages.open('sheet', still);
    await present(page, 'resizable', 'Open Resizable');
    const medium = await read(page, 'resizable');

    const scroll = await drag(page, { x: 195, y: medium.top + 250 }, -180);
    await scroll.release();
    await settle(page, 'resizable');

    expect(await read(page, 'resizable')).toMatchObject({
      detent: 'medium',
      height: medium.height,
      top: medium.top,
    });
    const scrolled = await page.locator('#resizable').evaluate((sheet) => sheet.scrollTop);
    expect(scrolled).toBeGreaterThan(100);
  });

  it('opens and closes without script', async () => {
    const { page } = await pages.open('sheet', { ...phone, javaScriptEnabled: false });
    const sheet = page.locator('#fixed');
    const open = () => sheet.evaluate((dialog) => dialog.hasAttribute('open'));
    // With script off the driver cannot tell when a moving element has come to
    // rest, so the test waits for the sheet's entrance itself.
    const moving = () => sheet.evaluate((dialog) => dialog.getAnimations().length > 0);

    await page.getByRole('button', { name: 'Open Fixed' }).click();
    await expect.poll(open).toBe(true);
    await expect.poll(moving, { timeout: 5000 }).toBe(false);

    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(open).toBe(false);
  });

  it.each(
    /** @type {const} */ (['light', 'dark']).flatMap((scheme) =>
      /** @type {const} */ (['no-preference', 'more']).map(
        (contrast) => /** @type {const} */ ([scheme, contrast]),
      ),
    ),
  )(
    'keeps its words legible over any page beneath it, %s with %s contrast',
    async (scheme, contrast) => {
      const { page } = await pages.open('sheet', { ...still, colorScheme: scheme, contrast });
      await present(page, 'fixed', 'Open Fixed');
      expect(await illegibleOverAnyPage(page, '#fixed')).toEqual([]);
    },
  );

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'sheet')).toEqual([]);
  });
});
