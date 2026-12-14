import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { forced, overflowing, phone, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * Open the fixture once its gauges are drawn.
 *
 * @param {import('playwright').BrowserContextOptions} [options]
 */
async function open(options = phone) {
  const opened = await pages.open('segment-gauge', options);
  await opened.page.waitForFunction(
    () => document.querySelectorAll('#unknown .segment-gauge-mark').length === 1,
  );
  return opened;
}

/**
 * The path, or other attribute, of each part of a gauge a selector finds.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {string} [attribute]
 */
const drawn = (page, selector, attribute = 'd') =>
  page.$$eval(
    selector,
    (parts, attribute) => parts.map((part) => part.getAttribute(attribute)),
    attribute,
  );

/**
 * A computed style of the first part a selector finds.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {string} property
 */
const painted = (page, selector, property) =>
  page.$eval(
    selector,
    (part, property) => getComputedStyle(part).getPropertyValue(property),
    property,
  );

/**
 * A token's color, or a system color's, as the page resolves it.
 *
 * @param {import('playwright').Page} page
 * @param {string} token
 */
const token = (page, token) =>
  page.evaluate((token) => {
    const probe = document.createElement('i');
    probe.style.color = token.startsWith('--') ? `var(${token})` : token;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);

/**
 * Whether a gauge is in a state.
 *
 * @param {import('playwright').Page} page
 * @param {string} id
 * @param {string} state
 */
const inState = (page, id, state) =>
  page.locator(`#${id}`).evaluate((gauge, state) => gauge.matches(`:state(${state})`), state);

describe('a segment gauge', () => {
  it('cuts its ring into equal arcs from the top clockwise, a gap between each two', async () => {
    const { page, problems } = await open();
    expect(await drawn(page, '#segments .segment-gauge-segment', 'data-state')).toEqual([
      'positive',
      'caution',
      'off',
      'waiting',
    ]);
    const tracks = await drawn(page, '#segments .segment-gauge-track');
    expect(tracks).toHaveLength(4);
    // Four arcs of 76 degrees, from 7 to 83 and on to 277 to 353.
    expect(tracks[0]).toBe('M 54.87 10.30 A 40 40 0 0 1 89.70 45.13');
    expect(tracks[3]).toBe('M 10.30 45.13 A 40 40 0 0 1 45.13 10.30');
    expect(problems).toEqual([]);
  });

  it('fills each arc from its start as far as its fraction, and an empty one not at all', async () => {
    const { page } = await open();
    expect(await drawn(page, '#segments .segment-gauge-fill')).toEqual([
      'M 54.87 10.30 A 40 40 0 0 1 89.70 45.13',
      // Four tenths of the arc from 97 to 173 degrees.
      'M 89.70 54.87 A 40 40 0 0 1 81.78 74.30',
    ]);
  });

  it('makes one segment the whole ring, short of meeting itself', async () => {
    const { page } = await open();
    expect(await drawn(page, '#one .segment-gauge-fill')).toEqual([
      'M 50.00 10.00 A 40 40 0 1 1 49.93 10.00',
    ]);
  });

  it('shows a value against its mark, the arc between them, and whether it stands above', async () => {
    const { page } = await open();
    expect(await inState(page, 'up', 'value')).toBe(true);
    expect(await inState(page, 'up', 'up')).toBe(true);
    expect(await inState(page, 'up', 'down')).toBe(false);
    // From the mark at half the ring to the value at eight tenths of it.
    expect(await drawn(page, '#up .segment-gauge-fill')).toEqual([
      'M 50.35 90.00 A 40 40 0 0 1 11.79 38.17',
    ]);
    expect(await drawn(page, '#up .segment-gauge-mark')).toHaveLength(1);
    expect(await drawn(page, '#up .segment-gauge-knob', 'cx')).toHaveLength(1);
    expect(await inState(page, 'down', 'down')).toBe(true);
    expect(await inState(page, 'down', 'up')).toBe(false);
    expect(await inState(page, 'segments', 'value')).toBe(false);
  });

  it('draws a mark alone where no value is known', async () => {
    const { page } = await open();
    expect(await drawn(page, '#unknown .segment-gauge-fill')).toEqual([]);
    expect(await drawn(page, '#unknown .segment-gauge-knob', 'cx')).toEqual([]);
    expect(await inState(page, 'unknown', 'up')).toBe(false);
    expect(await inState(page, 'unknown', 'down')).toBe(false);
  });

  it('sets a value beyond the range at its nearer end, the whole range short of a turn', async () => {
    const { page } = await open();
    const knob = (/** @type {number} */ value) =>
      page.evaluate((value) => {
        const gauge = /** @type {any} */ (document.getElementById('up'));
        gauge.reading = { mark: 0.5, value };
        const part = /** @type {Element} */ (gauge.querySelector('.segment-gauge-knob'));
        return [part.getAttribute('cx'), part.getAttribute('cy')];
      }, value);
    // At the top, and a degree short of it.
    expect(await knob(-0.2)).toEqual(['50.00', '10.00']);
    expect(await knob(1)).toEqual(['49.30', '10.01']);
    expect(await knob(1.4)).toEqual(['49.30', '10.01']);
  });

  it('colors each arc by its state and a value by where it stands, a page free to recolor', async () => {
    const { page } = await open();
    const green = await token(page, '--green');
    expect(
      await painted(page, '#segments [data-state="positive"] .segment-gauge-fill', 'stroke'),
    ).toBe(green);
    expect(
      await painted(page, '#segments [data-state="caution"] .segment-gauge-fill', 'stroke'),
    ).toBe(await token(page, '--yellow'));
    expect(await painted(page, '#segments [data-state="off"] .segment-gauge-track', 'stroke')).toBe(
      await token(page, '--gray'),
    );
    expect(await painted(page, '#up .segment-gauge-fill', 'stroke')).toBe(green);
    expect(await painted(page, '#up .segment-gauge-center', 'fill')).toBe(green);
    const red = await token(page, '--destructive');
    expect(await painted(page, '#down .segment-gauge-fill', 'stroke')).toBe(red);
    expect(await painted(page, '#down .segment-gauge-center', 'fill')).toBe(red);
    // A page gives its own color to a gauge, or to the part of the page it is in.
    await page.evaluate(() => {
      const button = /** @type {HTMLElement} */ (document.querySelector('button'));
      button.style.setProperty('--segment-gauge-caution', 'rgb(1, 2, 3)');
    });
    expect(
      await painted(page, '#segments [data-state="caution"] .segment-gauge-fill', 'stroke'),
    ).toBe('rgb(1, 2, 3)');
    // A state of the page's own has no color until the page gives it one.
    await page.evaluate(() => {
      const gauge = /** @type {any} */ (document.getElementById('one'));
      gauge.segments = [{ state: 'waiting', fraction: 0.5 }];
    });
    const waiting = '#one [data-state="waiting"] .segment-gauge-fill';
    expect(await painted(page, waiting, 'stroke')).toBe('none');
    await page.evaluate(() => {
      document.body.style.setProperty('--segment-gauge-waiting', 'var(--blue)');
      document.body.style.setProperty('--segment-gauge-off', 'rgb(4, 5, 6)');
    });
    expect(await painted(page, waiting, 'stroke')).toBe(await token(page, '--blue'));
    expect(await painted(page, '#segments [data-state="off"] .segment-gauge-track', 'stroke')).toBe(
      'rgb(4, 5, 6)',
    );
  });

  it('writes changed words into the text that holds them, changing no list of children', async () => {
    const { page } = await open();
    const written = await page.evaluate(() => {
      const gauge = /** @type {any} */ (document.getElementById('up'));
      const parts = ['.segment-gauge-center', '.segment-gauge-note'].map((selector) =>
        gauge.querySelector(selector),
      );
      const nodes = parts.map((part) => part.firstChild);
      const observer = new MutationObserver(() => {});
      observer.observe(gauge, { childList: true, subtree: true });
      gauge.center = '81%';
      gauge.note = 'of 60%';
      const lists = observer.takeRecords().length;
      const same = parts.every((part, index) => part.firstChild === nodes[index]);
      const text = parts.map((part) => part.textContent);
      // Words taken away leave nothing behind, and words given again are whole.
      gauge.note = '';
      const emptied = parts[1].childNodes.length;
      gauge.note = 'of 70%';
      return { lists, same, text, emptied, again: parts[1].textContent };
    });
    expect(written).toEqual({
      lists: 0,
      same: true,
      text: ['81%', 'of 60%'],
      emptied: 0,
      again: 'of 70%',
    });
  });

  it('says its words at its center and beneath it, and is a picture assistive technology skips', async () => {
    const { page } = await open();
    expect(await page.locator('#segments .segment-gauge-center').textContent()).toBe('0:52');
    expect(await page.locator('#up .segment-gauge-note').textContent()).toBe('of 50%');
    expect(await page.locator('#segments svg').getAttribute('aria-hidden')).toBe('true');
    expect(await page.getByRole('button', { name: '0:52 left, 2 of 4 steps done' }).count()).toBe(
      1,
    );
  });

  it('draws its ring again only where what it shows has changed', async () => {
    const { page } = await open();
    const kept = await page.evaluate(() => {
      const gauge = /** @type {any} */ (document.getElementById('segments'));
      const before = gauge.querySelector('.segment-gauge-segment');
      gauge.segments = gauge.segments.map((/** @type {object} */ segment) => ({ ...segment }));
      const same = gauge.querySelector('.segment-gauge-segment') === before;
      gauge.segments = [{ state: 'positive', fraction: 0.5 }];
      return [same, gauge.querySelectorAll('.segment-gauge-segment').length];
    });
    expect(kept).toEqual([true, 1]);
  });

  it('draws its ring in the person’s own colors under forced colors', async () => {
    const { page } = await open(forced);
    expect(await painted(page, '#up .segment-gauge-fill', 'stroke')).toBe(
      await token(page, 'CanvasText'),
    );
    expect(await painted(page, '#segments .segment-gauge-track', 'stroke')).toBe(
      await token(page, 'GrayText'),
    );
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'segment-gauge')).toEqual([]);
  });
});
