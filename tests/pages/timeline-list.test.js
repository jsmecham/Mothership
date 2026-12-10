import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { forced, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/**
 * Open the fixture once its timeline is drawn.
 *
 * @param {import('playwright').BrowserContextOptions} [options]
 */
async function open(options = phone) {
  const opened = await pages.open('timeline-list', options);
  await opened.page.waitForFunction(() => document.querySelectorAll('#timeline li').length === 5);
  return opened;
}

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

describe('a timeline list', () => {
  it('is an ordered list named by its label, each entry its time, a dot and its words', async () => {
    const { page, problems } = await open();
    const list = page.getByRole('list', { name: 'The delivery so far' });
    expect(await list.evaluate((element) => element.localName)).toBe('ol');
    expect(await list.getByRole('listitem').allTextContents()).toEqual([
      '9:02The order was placed.',
      '9:40The order was packed.',
      '11:15The van left late.',
      '13:30Nobody was home to sign for it.',
      '17:00It is due again this evening.',
    ]);
    expect(
      await page.locator('#timeline .timeline-list-dot').first().getAttribute('aria-hidden'),
    ).toBe('true');
    expect(
      await page.locator('#timeline li').evaluateAll((rows) => rows.map((row) => row.dataset.tone)),
    ).toEqual(['neutral', 'positive', 'caution', 'destructive', 'pending']);
    expect(problems).toEqual([]);
  });

  it('colors each dot by its tone, an entry still to come an empty dot and quiet words', async () => {
    const { page } = await open();
    const dot = (/** @type {string} */ tone) =>
      style(page, `#timeline li[data-tone="${tone}"] .timeline-list-dot`, 'background-color');
    expect(await dot('neutral')).toBe(await token(page, '--gray'));
    expect(await dot('positive')).toBe(await token(page, '--green'));
    expect(await dot('caution')).toBe(await token(page, '--yellow'));
    expect(await dot('destructive')).toBe(await token(page, '--destructive'));
    expect(await dot('pending')).toBe('rgba(0, 0, 0, 0)');
    expect(
      await style(page, '#timeline li[data-tone="pending"] .timeline-list-dot', 'box-shadow'),
    ).not.toBe('none');
    expect(
      await style(page, '#timeline li[data-tone="pending"] .timeline-list-text', 'color'),
    ).toBe(await token(page, '--label-secondary'));
    // A page gives a tone its own color, on the list or around it.
    await page.evaluate(() => {
      document.body.style.setProperty('--timeline-list-positive', 'rgb(1, 2, 3)');
    });
    expect(await dot('positive')).toBe('rgb(1, 2, 3)');
  });

  it('keeps the row of each entry that stays as entries come, go and change', async () => {
    const { page } = await open();
    const kept = await page.evaluate(() => {
      const timeline = /** @type {any} */ (document.getElementById('timeline'));
      const before = timeline.querySelector('li[data-key="late"]');
      const [ordered, packed, late, , again] = timeline.entries;
      timeline.entries = [
        { ...late, tone: 'positive', text: 'The van caught up.' },
        ordered,
        packed,
        again,
      ];
      const rows = [...timeline.querySelectorAll('li')];
      return {
        same: rows[0] === before,
        keys: rows.map((row) => row.dataset.key),
        text: rows[0].textContent,
        tone: rows[0].dataset.tone,
      };
    });
    expect(kept).toEqual({
      same: true,
      keys: ['late', 'ordered', 'packed', 'again'],
      text: '11:15The van caught up.',
      tone: 'positive',
    });
  });

  it('sets each time on one line, in a column the dots line up beside', async () => {
    const { page } = await open();
    const times = await page.locator('#timeline .timeline-list-time').evaluateAll((all) =>
      all.map((time) => {
        const lines = document.createRange();
        lines.selectNodeContents(time);
        return { lines: lines.getClientRects().length, end: time.getBoundingClientRect().right };
      }),
    );
    expect(times.map((time) => time.lines)).toEqual([1, 1, 1, 1, 1]);
    expect(new Set(times.map((time) => Math.round(time.end))).size).toBe(1);
  });

  it('lines its dots up beside the longest time, whatever the times are like', async () => {
    const { page } = await open();
    await page.locator('#timeline').evaluate((element) => {
      /** @type {any} */ (element).entries = [
        { key: 'day', time: 'Thu', text: 'Paused.' },
        { key: 'morning', time: '2:00 AM', text: 'Missed.' },
        { key: 'night', time: '11:00 PM', text: 'Backs up tonight.' },
      ];
    });
    const dots = await page
      .locator('#timeline .timeline-list-dot')
      .evaluateAll((all) => all.map((dot) => Math.round(dot.getBoundingClientRect().left)));
    expect(dots).toHaveLength(3);
    expect(new Set(dots).size).toBe(1);
  });

  it('takes the data a page gave it before it was defined', async () => {
    const { page } = await open();
    const drawn = await page.evaluate(() => {
      const element = /** @type {any} */ (document.createElement('late-timeline-list'));
      element.entries = [{ key: 'one', time: '9:41', text: 'Backed up.' }];
      document.body.append(element);
      const defined = /** @type {any} */ (customElements.get('timeline-list'));
      defined.define.call(class extends defined {}, 'late-timeline-list');
      return element.querySelectorAll('li').length === 1;
    });
    expect(drawn).toBe(true);
  });

  it('follows its label', async () => {
    const { page } = await open();
    const named = () => page.locator('#timeline ol').getAttribute('aria-label');
    await page.locator('#timeline').evaluate((timeline) => timeline.setAttribute('label', 'Today'));
    expect(await named()).toBe('Today');
    await page.locator('#timeline').evaluate((timeline) => timeline.removeAttribute('label'));
    expect(await named()).toBeNull();
  });

  it('rings each dot under forced colors', async () => {
    const { page } = await open(forced);
    expect(await style(page, '#timeline .timeline-list-dot', 'border-top-style')).toBe('solid');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'timeline-list')).toEqual([]);
  });
});
