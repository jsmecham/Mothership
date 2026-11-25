import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a toggle', () => {
  it.each(['#long-check', '#long-radio'])(
    'wraps the label of %s beside its control, never beneath it',
    async (selector) => {
      const { page, problems } = await pages.open('toggle');
      const label = await box(page, selector);
      const control = await box(page, `${selector} input`);
      expect(label.height).toBeGreaterThan(control.height + 10);
      expect(control.top).toBe(label.top);
      expect(problems).toEqual([]);
    },
  );

  it('marks a mixed checkbox with a bar, filled as a checked one is', async () => {
    const { page } = await pages.open('toggle');
    const mark = (/** @type {string} */ id) =>
      page.evaluate((id) => {
        const box = /** @type {HTMLInputElement} */ (document.getElementById(id));
        return getComputedStyle(box, '::before').clipPath;
      }, id);
    const check = await mark('on');
    expect(await mark('mixed')).toBe(check);

    await page.evaluate(() => {
      /** @type {HTMLInputElement} */ (document.getElementById('mixed')).indeterminate = true;
    });
    expect(await mark('mixed')).toContain('inset');
    expect(await mark('mixed')).not.toBe(check);
    await expect
      .poll(() => style(page, '#mixed', 'background-color'))
      .toBe(await style(page, '#on', 'background-color'));
    expect(await style(page, '#off', 'background-color')).not.toBe(
      await style(page, '#on', 'background-color'),
    );
  });

  it('sits inside the height of a list row', async () => {
    const { page } = await pages.open('toggle');
    const heights = await Promise.all(
      ['#switch-row', '#check-row', '#plain-row'].map(async (row) => (await box(page, row)).height),
    );
    expect(heights).toEqual([50, 50, 50]);
  });

  it("draws a switch the size of the system's where the browser has none of its own", async () => {
    const { page } = await pages.open('toggle');
    const drawn = await page.evaluate(() => !CSS.supports('selector(input::thumb)'));
    if (!drawn) return;
    const control = await box(page, '#switch-row input');
    expect([control.width, control.height]).toEqual([64, 28]);
    // The thumb rests at the leading edge, and crosses to the trailing one.
    const position = () => style(page, '#switch-row input', 'background-position');
    const off = await position();
    await page.locator('#switch-row input').check();
    await expect.poll(position).toContain('calc(100% - 2px)');
    expect(off).not.toContain('100%');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'toggle')).toEqual([]);
  });
});
