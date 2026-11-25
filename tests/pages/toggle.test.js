import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages } from '#support/pages.js';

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

  it('sits inside the height of a list row', async () => {
    const { page } = await pages.open('toggle');
    const heights = await Promise.all(
      ['#switch-row', '#check-row', '#plain-row'].map(async (row) => (await box(page, row)).height),
    );
    expect(heights).toEqual([50, 50, 50]);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'toggle')).toEqual([]);
  });
});
