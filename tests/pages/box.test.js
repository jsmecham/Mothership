import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a box', () => {
  it('is a surface of its own, as wide as its place, with no border', async () => {
    const { page, problems } = await pages.open('box');
    const surface = await box(page, '#box');
    expect(surface.width).toBe(390 - 2 * surface.left);
    expect(await style(page, '#box', 'background-color')).not.toBe(
      await style(page, 'body', 'background-color'),
    );
    expect(Number.parseFloat(await style(page, '#box', 'border-top-width'))).toBe(0);
    expect(Number.parseFloat(await style(page, '#box', 'border-radius'))).toBeGreaterThan(8);
    expect(problems).toEqual([]);
  });

  it('sets its title quietly at the top, in line with what it holds', async () => {
    const { page } = await pages.open('box');
    const title = await box(page, '#title');
    const words = await box(page, '#words');
    expect(title.left).toBe(words.left);
    expect(words.top).toBeGreaterThanOrEqual(title.bottom);
    expect(Number.parseFloat(await style(page, '#title', 'font-size'))).toBeLessThan(
      Number.parseFloat(await style(page, '#words', 'font-size')),
    );
  });

  it('gives a box inside a box the next surface', async () => {
    const { page } = await pages.open('box');
    expect(await style(page, '#inner', 'background-color')).not.toBe(
      await style(page, '#box', 'background-color'),
    );
  });

  it('makes a fieldset a box, with its legend inside it as the title', async () => {
    const { page } = await pages.open('box');
    expect(await style(page, '#group', 'background-color')).toBe(
      await style(page, '#box', 'background-color'),
    );
    expect(Number.parseFloat(await style(page, '#group', 'border-top-width'))).toBe(0);
    const group = await box(page, '#group');
    const legend = await box(page, '#legend');
    expect(legend.top).toBeGreaterThan(group.top + 8);
    expect(legend.left).toBeGreaterThan(group.left + 8);
  });

  it('shows its edge where a boundary must be seen', async () => {
    const { page } = await pages.open('box', { contrast: 'more' });
    expect(Number.parseFloat(await style(page, '#box', 'border-top-width'))).toBe(1);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'box')).toEqual([]);
  });
});
