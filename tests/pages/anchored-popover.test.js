import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  box,
  colorAt,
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
 * The box of a popover's arrow: its reach either side of where it stands, and
 * the band between the popover's edge and the end of the outline drawn with it.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 */
const arrow = (page, id) =>
  page.locator(`#${id}`).evaluate((popover) => {
    const own = popover.getBoundingClientRect();
    const drawn = getComputedStyle(popover, '::before');
    const at = Number.parseFloat(drawn.getPropertyValue('--anchored-popover-arrow-x'));
    // The reach is a length the stylesheet works out from the gap, so a probe
    // measures it.
    const probe = document.createElement('div');
    probe.style.inlineSize = drawn.getPropertyValue('--anchored-popover-arrow-reach');
    document.body.append(probe);
    const reach = probe.getBoundingClientRect().width;
    probe.remove();
    // Before the element has placed it, the arrow stands at the popover's middle.
    const middle =
      own.left +
      (drawn.getPropertyValue('--anchored-popover-arrow-x').trim().endsWith('%')
        ? (own.width * at) / 100
        : at);
    const outline = {
      top: own.top + Number.parseFloat(drawn.top),
      height: Number.parseFloat(drawn.height),
    };
    const above = outline.top < own.top - 0.5;
    const top = above ? outline.top : own.bottom;
    const bottom = above ? own.top : outline.top + outline.height;
    return { left: middle - reach, width: 2 * reach, top, height: bottom - top, middle, bottom };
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
  // The arrow is placed as the popover says it has opened.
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

  /**
   * Make the page long, with the Summary button in the middle of it and its
   * popover on the side beneath, then scroll the button near the window's top
   * and open the popover.
   *
   * @param {import('playwright').Page} page
   */
  async function openMidPage(page) {
    await page.evaluate(() => {
      const main = /** @type {HTMLElement} */ (document.querySelector('main'));
      const control = /** @type {HTMLElement} */ (document.getElementById('below'));
      document.getElementById('summary')?.removeAttribute('side');
      main.append(control);
      for (let more = 0; more < 40; more += 1) {
        main.append(Object.assign(document.createElement('p'), { textContent: `More ${more}.` }));
      }
      control.scrollIntoView({ block: 'start' });
      window.scrollBy(0, -80);
    });
    await page.locator('#below').tap();
    await expectPlaced(page, 'summary', '#below');
  }

  /**
   * Scroll the page and wait until it has been drawn there.
   *
   * @param {import('playwright').Page} page
   * @param {number} by
   */
  const scroll = (page, by) =>
    page.evaluate(
      (by) =>
        new Promise((done) => {
          window.scrollBy(0, by);
          requestAnimationFrame(() => requestAnimationFrame(() => done(undefined)));
        }),
      by,
    );

  it('listens for no scrolling', async () => {
    const { page } = await open(phone);
    const heard = await page.evaluate(async () => {
      /** @type {string[]} */
      const heard = [];
      const listen = Reflect.get(EventTarget.prototype, 'addEventListener');
      EventTarget.prototype.addEventListener = function hear(type, ...rest) {
        if (type.startsWith('scroll')) {
          heard.push(type);
        }
        return Reflect.apply(listen, this, [type, ...rest]);
      };
      // A popover made, given its control, opened and closed, start to finish.
      const control = document.createElement('button');
      control.textContent = 'Fresh';
      const popover = /** @type {any} */ (document.createElement('anchored-popover'));
      popover.append(document.createElement('div'));
      document.body.append(control, popover);
      popover.anchor = control;
      popover.showPopover();
      await new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      });
      popover.hidePopover();
      EventTarget.prototype.addEventListener = listen;
      return heard;
    });
    expect(heard).toEqual([]);
  });

  it('moves with its control as the page scrolls, its side and its arrow kept, and reads no layout', async () => {
    const { page, problems } = await open(phone);
    await openMidPage(page);
    expect(await below(page, 'summary')).toBe(true);
    const before = await box(page, '#summary');
    // Every reading of where the popover or its control stands, from here on.
    await page.evaluate(() => {
      const read = Reflect.get(Element.prototype, 'getBoundingClientRect');
      Object.assign(window, { readings: 0 });
      Element.prototype.getBoundingClientRect = function count() {
        if (this.id === 'summary' || this.id === 'below') {
          /** @type {any} */ (window).readings += 1;
        }
        return Reflect.apply(read, this, []);
      };
    });
    for (let step = 0; step < 4; step += 1) {
      await scroll(page, -40);
    }
    expect(await page.evaluate(() => /** @type {any} */ (window).readings)).toBe(0);
    const after = await box(page, '#summary');
    expect(after.top - before.top).toBeCloseTo(160, 0);
    expect(after.height).toBe(before.height);
    await expectPlaced(page, 'summary', '#below');
    expect(await below(page, 'summary')).toBe(true);
    expect(problems).toEqual([]);
  });

  it('is laid out afresh where a scroll pushes it out of the window: shorter, then on the other side', async () => {
    const { page } = await open(phone);
    await openMidPage(page);
    const whole = await box(page, '#summary');
    // The room beneath the control shrinks: the popover stays there, its body scrolling.
    await scroll(page, -400);
    await expect.poll(async () => (await box(page, '#summary')).height).toBeLessThan(whole.height);
    await expectPlaced(page, 'summary', '#below');
    expect(await below(page, 'summary')).toBe(true);
    // No room is left beneath it: the popover takes the side above, and its arrow with it.
    await scroll(page, -300);
    await expect.poll(() => below(page, 'summary')).toBe(false);
    await expectPlaced(page, 'summary', '#below');
    expect(
      await page.locator('#summary').evaluate((popover) => popover.matches(':state(above)')),
    ).toBe(true);
  });

  it('is placed by its control as its invoker, with no anchor named on either', async () => {
    const { page, problems } = await open(phone);
    await page.locator('#end').tap();
    await expectPlaced(page, 'details', '#end');
    expect(await style(page, '#end', 'anchor-name')).toBe('none');
    expect(await page.locator('#end').getAttribute('style')).toBeNull();
    expect(
      await page
        .locator('#details')
        .evaluate((popover) => popover.style.getPropertyValue('position-anchor')),
    ).toBe('');
    expect(problems).toEqual([]);
  });

  for (const [name, show] of /** @type {const} */ ([
    ['showPopover()', 'show'],
    ['togglePopover(true)', 'toggle'],
  ])) {
    it(`opens beside its control when JavaScript calls ${name} without a source`, async () => {
      const { page } = await open(phone);
      await page.locator('#details').evaluate((element, show) => {
        const popover = /** @type {HTMLElement} */ (element);
        if (show === 'show') {
          popover.showPopover();
        } else {
          popover.togglePopover(true);
        }
      }, show);
      expect(await showing(page, 'details')).toBe(true);
      await expectPlaced(page, 'details', '#end');
    });
  }

  it('is hidden while its control is scrolled out of a box, and seen again when it returns', async () => {
    const { page, problems } = await open(phone);
    // The control that opens the details moved into a box of its own that scrolls.
    await page.evaluate(() => {
      const box = Object.assign(document.createElement('div'), { id: 'box' });
      box.style.setProperty('block-size', '200px');
      box.style.setProperty('overflow', 'auto');
      const inside = document.createElement('div');
      inside.style.setProperty('block-size', '800px');
      inside.append(/** @type {HTMLElement} */ (document.getElementById('end')));
      box.append(inside);
      document.querySelector('main')?.prepend(box);
    });
    await page.locator('#end').tap();
    await expectPlaced(page, 'details', '#end');
    /** Whether the popover is what is seen at its middle. */
    const seen = () =>
      page.locator('#details').evaluate((popover) => {
        const own = popover.getBoundingClientRect();
        const hit = document.elementFromPoint(own.left + own.width / 2, own.top + own.height / 2);
        return popover.contains(hit);
      });
    expect(await seen()).toBe(true);
    const scrollBox = (/** @type {number} */ to) =>
      page.locator('#box').evaluate((box, to) => {
        box.scrollTop = to;
      }, to);
    await scrollBox(150);
    expect((await box(page, '#end')).bottom).toBeLessThan((await box(page, '#box')).top);
    await expect.poll(seen).toBe(false);
    expect(await showing(page, 'details')).toBe(true);
    await scrollBox(0);
    await expect.poll(seen).toBe(true);
    await expectPlaced(page, 'details', '#end');
    expect(problems).toEqual([]);
  });

  it('is laid out afresh when the window changes size', async () => {
    const { page } = await open(phone);
    await page.locator('#end').tap();
    await expectPlaced(page, 'details', '#end');
    const before = await box(page, '#end');
    await page.setViewportSize({ width: 600, height: 500 });
    await expect.poll(async () => (await box(page, '#end')).left).toBeGreaterThan(before.left);
    await expectPlaced(page, 'details', '#end');
    expect(await below(page, 'details')).toBe(true);
  });

  it('stands its arrow at its control again when what it holds changes its size', async () => {
    const { page } = await open(phone);
    // A control near the window's edge, so the popover cannot center on it.
    await page.evaluate(() => {
      const control = /** @type {HTMLElement} */ (document.getElementById('below'));
      Object.assign(control.style, { position: 'fixed', top: '300px', left: '8px' });
      document.getElementById('summary')?.removeAttribute('side');
    });
    await page.locator('#below').tap();
    await expectPlaced(page, 'summary', '#below');
    const before = await box(page, '#summary');
    await page.evaluate(() => {
      const wide = document.createElement('p');
      wide.textContent = 'A line long enough that the popover grows wider to hold all of it.';
      document.getElementById('summary-body')?.append(wide);
    });
    await expect
      .poll(async () => (await box(page, '#summary')).width)
      .toBeGreaterThan(before.width);
    await expectPlaced(page, 'summary', '#below');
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
    // Its arrow is on the edge that faces its control, at its own middle.
    const panel = await box(page, '#details');
    const point = await arrow(page, 'details');
    expect(Math.abs(point.bottom - panel.top)).toBeLessThan(1);
    expect(Math.abs(point.middle - (panel.left + panel.width / 2))).toBeLessThan(1);
    await page.keyboard.press('Escape');
    await expect.poll(() => showing(page, 'details')).toBe(false);
  });

  it('takes the color of its surface and its arrow from one property', async () => {
    const { page } = await open(phone);
    await page.locator('#details').evaluate((popover) => {
      /** @type {HTMLElement} */ (popover).style.setProperty(
        '--anchored-popover-surface',
        'rgb(1, 2, 3)',
      );
    });
    await page.locator('#end').tap();
    // The surface and the arrow are one outline, drawn beneath the body.
    const drawn = await page
      .locator('#details')
      .evaluate((popover) => getComputedStyle(popover, '::before').backgroundColor);
    expect(drawn).toBe('rgb(1, 2, 3)');
    expect(await style(page, '#details', 'background-color')).toBe('rgba(0, 0, 0, 0)');
  });

  it('draws its edge along the outline of its surface and its arrow', async () => {
    const { page } = await open(phone);
    await page.locator('#end').tap();
    await expect.poll(() => below(page, 'details')).toBe(true);
    const [surface, edge] = await page.locator('#details').evaluate((popover) =>
      ['::before', '::after'].map((part) => {
        const drawn = getComputedStyle(popover, part);
        return { top: drawn.top, height: drawn.height, clip: drawn.clipPath };
      }),
    );
    expect(edge.top).toBe(surface.top);
    expect(edge.height).toBe(surface.height);
    // The edge is the band between the surface's outline and that path drawn inside it.
    expect(
      edge.clip.startsWith(surface.clip.replace(/\)$/, '').replace('shape(', 'shape(evenodd ')),
    ).toBe(true);
    // The glass fills the arrow, out past the popover's edge, and not beside it.
    const tip = await arrow(page, 'details');
    const y = Math.round(tip.bottom - 3);
    await expect
      .poll(
        async () =>
          String(await colorAt(page, Math.round(tip.middle), y)) ===
          String(await colorAt(page, Math.round(tip.middle + tip.width / 2 + 8), y)),
      )
      .toBe(false);
  });

  it('keeps an edge and its arrow under forced colors', async () => {
    const { page } = await open(forced);
    await page.locator('#end').tap();
    const [surface, edge] = await page
      .locator('#details')
      .evaluate((popover) =>
        ['::before', '::after'].map((part) => getComputedStyle(popover, part).backgroundColor),
      );
    expect(surface).not.toBe('rgba(0, 0, 0, 0)');
    expect(edge).not.toBe('rgba(0, 0, 0, 0)');
    expect(edge).not.toBe(surface);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'anchored-popover')).toEqual([]);
  });
});
