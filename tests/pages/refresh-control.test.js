import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, drag, forced, overflowing, phone, startPages } from '#support/pages.js';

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
