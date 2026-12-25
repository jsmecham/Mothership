import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  box,
  colorAt,
  desktop,
  drag,
  forced,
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

/** A phone where motion is reduced, so the content settles at once. */
const still = { ...phone, reducedMotion: /** @type {const} */ ('reduce') };

/**
 * @param {import('playwright').BrowserContextOptions} [options]
 */
async function open(options = still) {
  const opened = await pages.open('refresh-control', options);
  await opened.page.waitForFunction(() => customElements.get('refresh-control'));
  const rest = (await box(opened.page, 'h1')).top;
  const edge = (await box(opened.page, 'main')).top;
  return { ...opened, rest, edge };
}

/** @param {import('playwright').Page} page */
const read = (page) =>
  page.evaluate(() => {
    const control = /** @type {HTMLElement} */ (document.querySelector('refresh-control'));
    return {
      shown: getComputedStyle(control).visibility === 'visible',
      refreshing: control.matches(':state(refreshing)'),
      spokes: Number(getComputedStyle(control).getPropertyValue('--refresh-control-spokes')),
      refreshes: Number(document.body.dataset.refreshes ?? 0),
      height: control.offsetHeight,
      top: control.getBoundingClientRect().top,
    };
  });

/**
 * The names of the progress bars in the page's accessibility tree, which a
 * custom element's own role and name reach only through the browser.
 *
 * @param {import('playwright').Page} page
 */
async function progressBars(page) {
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send('Accessibility.getFullAXTree');
  return nodes
    .filter((node) => !node.ignored && node.role?.value === 'progressbar')
    .map((node) => node.name?.value);
}

/** @param {import('playwright').Page} page */
const top = async (page) => (await box(page, 'h1')).top;

/** @param {import('playwright').Page} page */
const end = (page) => page.evaluate(() => /** @type {any} */ (window).endRefresh());

const finger = { x: 195, y: 300 };

describe('a refresh control', () => {
  it('stays hidden and moves nothing until the content is pulled', async () => {
    const { page, problems, rest } = await open();
    const state = await read(page);
    expect(state.shown).toBe(false);
    expect(state.refreshes).toBe(0);
    expect(await progressBars(page)).toEqual([]);
    // The content stands where it would without the control.
    await page.evaluate(() => document.querySelector('refresh-control')?.remove());
    expect(await top(page)).toBe(rest);
    expect(problems).toEqual([]);
  });

  it("moves as the system's control does for the same travel of a finger", async () => {
    // Positions read from the system's own control in a scroller as tall as
    // this window, 844 points, under the same rubber band.
    const { page, rest } = await open();
    const { height } = await read(page);
    const pull = await drag(page, finger, 0);
    const moved = async (/** @type {number} */ to) => {
      await pull.move(to);
      return (await top(page)) - rest;
    };
    // The first 10 points go by, and the control is uncovered point for point.
    expect(await moved(8)).toBe(0);
    expect(await moved(40)).toBeCloseTo(30, 0);
    expect(await moved(10 + height)).toBeCloseTo(height, 0);
    // From there the content resists.
    const window = 844;
    expect(await moved(210 + height)).toBeCloseTo(
      height + (1 - 1 / ((200 * 0.55) / window + 1)) * window,
      0,
    );
    // It refreshes at about a fifth of the window's height, and not before.
    expect(await moved(280)).toBeLessThan(window * 0.198);
    expect((await read(page)).refreshes).toBe(0);
    expect(await moved(310)).toBeGreaterThan(window * 0.198);
    expect((await read(page)).refreshes).toBe(1);
    await pull.release();
  });

  it('is pulled again and again without a miss', async () => {
    const { page, rest } = await open(phone);
    for (const pause of [0, 60, 150, 300, 0, 60]) {
      const pull = await drag(page, finger, 90);
      expect((await top(page)) - rest).toBeGreaterThan(40);
      await pull.release();
      await page.waitForTimeout(pause);
    }
    await expect.poll(() => top(page)).toBe(rest);
    expect((await read(page)).refreshes).toBe(0);
  });

  it('leaves a finger that moves across to the browser', async () => {
    const { page, rest } = await open();
    const held = await page.evaluate(() => {
      const main = /** @type {Element} */ (document.querySelector('main'));
      const send = (
        /** @type {string} */ type,
        /** @type {number} */ x,
        /** @type {number} */ y,
      ) => {
        const touch = new Touch({ identifier: 1, target: main, clientX: x, clientY: y });
        const event = new TouchEvent(type, { touches: [touch], cancelable: true, bubbles: true });
        main.dispatchEvent(event);
        return event.defaultPrevented;
      };
      send('touchstart', 100, 300);
      return [send('touchmove', 112, 302), send('touchmove', 140, 360)];
    });
    expect(held).toEqual([false, false]);
    expect(await top(page)).toBe(rest);
  });

  it("stands in a bounce of the browser's own, and refreshes when a finger opens it", async () => {
    const { page } = await open();
    // Chromium has no bounce, so the page's scroll position is told as Safari
    // tells it: below zero.
    const seen = await page.evaluate(async () => {
      const main = /** @type {HTMLElement} */ (document.querySelector('main'));
      const control = /** @type {HTMLElement} */ (document.querySelector('refresh-control'));
      const page = /** @type {Element} */ (document.scrollingElement);
      let at = 0;
      Object.defineProperty(page, 'scrollTop', { get: () => at });
      const send = (/** @type {string} */ type, /** @type {number} */ y) => {
        const touch = new Touch({ identifier: 1, target: main, clientX: 100, clientY: y });
        const touches = type === 'touchend' ? [] : [touch];
        main.dispatchEvent(new TouchEvent(type, { touches, bubbles: true }));
      };
      const bounce = (/** @type {number} */ by) => {
        at = -by;
        document.dispatchEvent(new Event('scroll'));
      };
      const state = () => ({
        shown: control.matches(':state(pulled)'),
        refreshes: Number(document.body.dataset.refreshes ?? 0),
      });
      const seen = /** @type {{ shown: boolean, refreshes: number }[]} */ ([]);
      const pull = () => {
        send('touchstart', 200);
        send('touchmove', 210);
        bounce(60);
        seen.push(state());
        bounce(200);
        seen.push(state());
        send('touchend', 210);
        bounce(0);
      };
      // Content with something above it is not where the bounce opens.
      const header = document.createElement('header');
      header.textContent = 'Reminders';
      document.body.prepend(header);
      pull();
      header.remove();
      pull();
      return seen;
    });
    expect(seen).toEqual([
      { shown: false, refreshes: 0 },
      { shown: false, refreshes: 0 },
      { shown: true, refreshes: 0 },
      { shown: true, refreshes: 1 },
    ]);
    await end(page);
    await expect.poll(async () => (await read(page)).shown).toBe(false);
  });

  it('follows a short pull with resistance, reveals some spokes and springs back', async () => {
    const { page, rest } = await open();
    const pull = await drag(page, finger, 80);
    const moved = (await top(page)) - rest;
    expect(moved).toBeGreaterThan(20);
    expect(moved).toBeLessThan(80);
    const state = await read(page);
    expect(state.shown).toBe(true);
    expect(state.spokes).toBeGreaterThan(0);
    expect(state.spokes).toBeLessThan(8);
    expect(state.refreshing).toBe(false);
    // The first spoke, at the top of the ring, is drawn; the last is not yet.
    const ring = await page.evaluate(() => {
      const control = /** @type {HTMLElement} */ (document.querySelector('refresh-control'));
      const { left, top, width, height } = control.getBoundingClientRect();
      const size = Number.parseFloat(getComputedStyle(control, '::before').width);
      return { x: left + width / 2, y: top + height / 2, out: size * 0.35 };
    });
    const ground = await colorAt(page, ring.x, ring.y);
    expect(await colorAt(page, ring.x, ring.y - ring.out)).not.toEqual(ground);
    const across = ring.out * Math.SQRT1_2;
    expect(await colorAt(page, ring.x - across, ring.y - across)).toEqual(ground);

    await pull.release();
    await expect.poll(() => top(page)).toBe(rest);
    expect(await read(page)).toMatchObject({ shown: false, refreshes: 0 });
  });

  it('refreshes under the finger once pulled far enough, rests below it, and returns', async () => {
    const { page, problems, rest, edge } = await open();
    const pull = await drag(page, finger, 400);
    // The refresh begins before the finger lifts, as the system's does.
    expect(await read(page)).toMatchObject({ refreshing: true, refreshes: 1, spokes: 8 });
    // A gap taller than the control keeps the control at its top.
    expect((await read(page)).top).toBeCloseTo(edge, 0);
    expect(await progressBars(page)).toEqual(['Checking for new reminders']);

    await pull.release();
    const { height } = await read(page);
    await expect.poll(() => top(page)).toBeCloseTo(rest + height, 0);
    expect((await read(page)).shown).toBe(true);

    await end(page);
    await expect.poll(() => top(page)).toBe(rest);
    expect(await read(page)).toMatchObject({ shown: false, refreshing: false, refreshes: 1 });
    expect(await progressBars(page)).toEqual([]);
    expect(problems).toEqual([]);
  });

  it('sends one refresh however often it is pulled while refreshing', async () => {
    const { page } = await open();
    await (await drag(page, finger, 400)).release();
    await (await drag(page, finger, 400)).release();
    expect((await read(page)).refreshes).toBe(1);
    await end(page);
    await expect.poll(async () => (await read(page)).refreshing).toBe(false);
    await (await drag(page, finger, 400)).release();
    expect((await read(page)).refreshes).toBe(2);
  });

  it('keeps the content below it while a finger holds it past the end of a refresh', async () => {
    const { page, rest } = await open();
    const pull = await drag(page, finger, 400);
    await end(page);
    await expect.poll(async () => (await read(page)).refreshing).toBe(false);
    expect((await top(page)) - rest).toBeGreaterThan(100);
    await pull.release();
    await expect.poll(() => top(page)).toBe(rest);
  });

  it('sends one refresh for a pull, however far the finger moves once it is done', async () => {
    const { page, rest } = await open();
    const pull = await drag(page, finger, 300);
    await end(page);
    await expect.poll(async () => (await read(page)).refreshing).toBe(false);
    await pull.move(340);
    expect(await read(page)).toMatchObject({ refreshing: false, refreshes: 1 });
    await pull.release();
    await expect.poll(() => top(page)).toBe(rest);
    // The next pull refreshes again.
    await (await drag(page, finger, 400)).release();
    expect((await read(page)).refreshes).toBe(2);
  });

  it('follows a finger whose first move is neither up nor down', async () => {
    const { page, rest } = await open();
    const pull = await drag(page, finger, 0);
    await pull.move(40);
    await pull.move(80);
    expect((await top(page)) - rest).toBeGreaterThan(20);
    await pull.release();
    await expect.poll(() => top(page)).toBe(rest);
  });

  it('is caught by a finger while the content is still returning', async () => {
    const { page, rest } = await open(phone);
    await (await drag(page, finger, 150)).release();
    const pull = await drag(page, finger, 60);
    const caught = (await top(page)) - rest;
    expect(caught).toBeGreaterThan(20);
    // Held, it stays: the motion it was caught from does not carry it on.
    await page.waitForTimeout(900);
    expect((await top(page)) - rest).toBeCloseTo(caught, 0);
    await pull.release();
    await expect.poll(async () => (await read(page)).shown).toBe(false);
    expect(await top(page)).toBe(rest);
    expect((await read(page)).refreshes).toBe(0);
  });

  it('turns from the solid ring of a pull, and keeps turning as it leaves', async () => {
    const { page, rest } = await open(phone);
    // The first frame of the turning is the ring the pull ended with, and the
    // spokes fade to their own levels from there. They are read as the turning
    // begins, since the fade is soon over and its animation gone.
    await page.evaluate(() => {
      const control = /** @type {Element} */ (document.querySelector('refresh-control'));
      const read = () => {
        const animations = control.getAnimations({ subtree: true });
        const at = (/** @type {number} */ time) => {
          for (const animation of animations) {
            animation.pause();
            animation.currentTime = time;
          }
          return getComputedStyle(control, '::before').getPropertyValue('--refresh-control-fade');
        };
        Object.assign(window, { levels: [at(0), at(200), at(500)].map(Number) });
        animations.forEach((animation) => animation.play());
      };
      control.addEventListener('refresh', read, { once: true });
    });
    const pull = await drag(page, finger, 400);
    await page.waitForFunction(() => 'levels' in window);
    const levels = await page.evaluate(() => /** @type {any} */ (window).levels);
    expect(levels[0]).toBe(0);
    expect(levels[1]).toBeGreaterThan(0);
    expect(levels[1]).toBeLessThan(1);
    expect(levels[2]).toBe(1);

    await pull.release();
    await page.waitForTimeout(900);
    await end(page);
    await expect.poll(async () => (await read(page)).refreshing).toBe(false);
    const turning = () =>
      page.evaluate(() => document.querySelector('refresh-control')?.matches(':state(turning)'));
    expect(await turning()).toBe(true);
    await expect.poll(() => top(page)).toBe(rest);
    await expect.poll(turning).toBe(false);
  });

  it('leaves a pull to scroll the page when the page is scrolled', async () => {
    const { page } = await open();
    await page.evaluate(() => {
      document.body.style.paddingBlockEnd = '200vh';
      scrollTo(0, 200);
    });
    const before = await top(page);
    await (await drag(page, finger, 120)).release();
    expect((await read(page)).refreshes).toBe(0);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(200);
    expect(await top(page)).toBeGreaterThan(before);
  });

  it('refreshes from a button as a pull would, joining a refresh under way', async () => {
    const { page, rest } = await open(desktop);
    await page.getByRole('button', { name: 'Refresh' }).click();
    await page.getByRole('button', { name: 'Refresh' }).click();
    const { height } = await read(page);
    await expect.poll(() => top(page)).toBeCloseTo(rest + height, 0);
    expect(await read(page)).toMatchObject({ shown: true, refreshing: true, refreshes: 1 });
    await end(page);
    await expect.poll(() => top(page)).toBe(rest);
  });

  it('turns its indicator in the colors a person has chosen', async () => {
    const { page } = await open({ ...forced, reducedMotion: 'reduce' });
    await (await drag(page, finger, 400)).release();
    expect(
      await page.evaluate(
        () =>
          getComputedStyle(/** @type {Element} */ (document.querySelector('refresh-control')))
            .color,
      ),
    ).toBe(
      await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = 'CanvasText';
        document.body.append(probe);
        return getComputedStyle(probe).color;
      }),
    );
  });

  it('fits from 320 to 1280 points wide and at the largest text sizes', async () => {
    expect(await overflowing(pages, 'refresh-control')).toEqual([]);
  });
});
