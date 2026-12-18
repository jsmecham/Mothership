import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, forced, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('metrics', () => {
  it('lays two tiles across a phone, every one in a row as tall as the others', async () => {
    const { page, problems } = await pages.open('metrics');
    const steps = await box(page, '#steps');
    const change = await box(page, '#change');
    const goal = await box(page, '#goal');
    const sleep = await box(page, '#sleep');
    expect(change.top).toBe(steps.top);
    expect(goal.top).toBeGreaterThan(steps.bottom);
    expect(sleep.top).toBe(goal.top);
    expect(Math.abs(steps.width - change.width)).toBeLessThan(1);
    expect(steps.height).toBe(change.height);
    expect(goal.height).toBe(sleep.height);
    expect(goal.height).toBe(steps.height);
    expect(problems).toEqual([]);
  });

  it('lays more across a wide window, as many as fit', async () => {
    const { page } = await pages.open('metrics', desktop);
    const tops = await Promise.all(
      ['#steps', '#change', '#goal', '#sleep'].map(async (id) => (await box(page, id)).top),
    );
    expect(new Set(tops).size).toBe(1);
  });

  it('sets each tile on a surface of its own, and the next surface inside a box', async () => {
    const { page } = await pages.open('metrics');
    const surface = await style(page, '#steps', 'background-color');
    expect(surface).not.toBe(await style(page, 'body', 'background-color'));
    expect(
      Number.parseFloat(await style(page, '#steps', 'border-top-left-radius')),
    ).toBeGreaterThan(8);
    expect(await style(page, '#nested', 'background-color')).not.toBe(surface);
  });

  it('sets the value large and bold in numbers of one width, above its quiet detail', async () => {
    const { page } = await pages.open('metrics');
    const size = (/** @type {string} */ selector) =>
      style(page, selector, 'font-size').then(Number.parseFloat);
    expect(await size('#steps-value')).toBeGreaterThan(await size('#steps-label'));
    expect(Number(await style(page, '#steps-value', 'font-weight'))).toBeGreaterThanOrEqual(700);
    expect(await style(page, '#steps-value', 'font-variant-numeric')).toBe('tabular-nums');
    expect(await style(page, '#steps-detail', 'color')).toBe(
      await style(page, '#steps-label', 'color'),
    );
    expect(await style(page, '#steps-label', 'color')).not.toBe(
      await style(page, '#steps-value', 'color'),
    );
    const label = await box(page, '#steps-label');
    const value = await box(page, '#steps-value');
    const detail = await box(page, '#steps-detail');
    expect(value.top).toBeGreaterThanOrEqual(label.bottom);
    expect(detail.top).toBeGreaterThanOrEqual(value.bottom);
    expect(value.left).toBe(label.left);
  });

  it('colors a value and its icon by its tone', async () => {
    const { page } = await pages.open('metrics');
    const neutral = await style(page, '#steps-value', 'color');
    const positive = await style(page, '#change-value', 'color');
    const caution = await style(page, '#caution-value', 'color');
    const destructive = await style(page, '#sleep-value', 'color');
    expect(new Set([neutral, positive, caution, destructive]).size).toBe(4);
    expect(await style(page, '#change-value svg', 'fill')).toBe(positive);
    const icon = await box(page, '#change-value svg');
    expect(icon.width).toBeGreaterThan(8);
    expect(icon.width).toBeLessThan(
      Number.parseFloat(await style(page, '#change-value', 'font-size')),
    );
  });

  it('makes a link or a button the whole tile, set as the others are, with a chevron', async () => {
    const { page } = await pages.open('metrics');
    const steps = await box(page, '#steps');
    for (const id of ['#goal', '#sleep']) {
      const tile = await box(page, id);
      expect(tile.width).toBe(steps.width);
      expect(await style(page, id, 'text-align')).toBe('start');
      expect(await style(page, id, 'border-top-left-radius')).toBe(
        await style(page, '#steps', 'border-top-left-radius'),
      );
      expect(await style(page, id, 'background-color')).toBe(
        await style(page, '#steps', 'background-color'),
      );
      expect(
        await page.evaluate(
          (id) =>
            getComputedStyle(/** @type {Element} */ (document.querySelector(id)), '::after')
              .content,
          id,
        ),
      ).not.toBe('none');
    }
    expect(await style(page, '#goal', 'text-decoration-line')).toBe('none');
    expect(await style(page, '#steps', 'cursor')).toBe('auto');
  });

  it('spans a progress bar across its tile', async () => {
    const { page } = await pages.open('metrics');
    const label = await box(page, '#goal-label');
    const bar = await box(page, '#goal-progress');
    expect(bar.left).toBe(label.left);
    const goal = await box(page, '#goal');
    expect(Math.abs(goal.right - bar.right - (label.left - goal.left))).toBeLessThan(1);
  });

  it('keeps every tile edged under forced colors', async () => {
    const { page } = await pages.open('metrics', forced);
    for (const id of ['#steps', '#goal', '#sleep']) {
      expect(Number.parseFloat(await style(page, id, 'border-top-width'))).toBe(1);
    }
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'metrics')).toEqual([]);
  });
});
