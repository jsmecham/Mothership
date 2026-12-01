import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('an empty state', () => {
  it('sets its title, its words and its action in the middle, one above the next', async () => {
    const { page, problems } = await pages.open('empty-state', desktop);
    const state = await box(page, '#empty');
    const middle = state.left + state.width / 2;
    const parts = await Promise.all(['#title', '#words', '#action'].map((part) => box(page, part)));
    for (const part of parts) {
      expect(Math.abs(part.left + part.width / 2 - middle)).toBeLessThan(1);
    }
    const [title, words, action] = parts;
    expect(words?.top).toBeGreaterThanOrEqual(title?.bottom ?? 0);
    expect(action?.top).toBeGreaterThan(words?.bottom ?? 0);
    // The action is as wide as its label, not as the state.
    expect(action?.width).toBeLessThan(state.width / 2);
    expect(problems).toEqual([]);
  });

  it('makes its title the largest thing in it, and its words quieter', async () => {
    const { page } = await pages.open('empty-state');
    expect(Number.parseFloat(await style(page, '#title', 'font-size'))).toBeGreaterThan(
      Number.parseFloat(await style(page, '#words', 'font-size')),
    );
    expect(await style(page, '#words', 'color')).not.toBe(await style(page, '#title', 'color'));
    expect(await style(page, '#words', 'text-align')).toBe('center');
  });

  it('keeps its words to a width that reads, in a wide window', async () => {
    const { page } = await pages.open('empty-state', { viewport: { width: 1280, height: 800 } });
    expect((await box(page, '#words')).width).toBeLessThanOrEqual(28 * 17 + 1);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'empty-state')).toEqual([]);
  });
});
