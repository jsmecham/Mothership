import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { apart, box, colorAt, forced, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a progress indicator', () => {
  it('is a thin bar as wide as its place when it has a value', async () => {
    const { page, problems } = await pages.open('progress-indicator');
    const bar = await box(page, '#bar');
    expect(bar.width).toBe(390 - 2 * bar.left);
    expect(bar.height).toBeLessThanOrEqual(8);
    expect(Number.parseFloat(await style(page, '#bar', 'border-radius'))).toBeGreaterThanOrEqual(
      bar.height / 2,
    );
    expect(problems).toEqual([]);
  });

  it('lines up with its label in a field', async () => {
    const { page } = await pages.open('progress-indicator');
    const text = await page.locator('label[for="bar"]').evaluate((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      return range.getBoundingClientRect().left;
    });
    const bar = await box(page, '#bar');
    expect(bar.left).toBe(text);
    expect(bar.right).toBe(390 - text);
  });

  it('fills its bar with the nearest accent, as far as the work has got', async () => {
    const { page } = await pages.open('progress-indicator');
    /** The color painted a part of the way along a bar. */
    const at = async (/** @type {string} */ id, /** @type {number} */ part) => {
      const bar = await box(page, `#${id}`);
      return colorAt(page, bar.left + bar.width * part, bar.top + bar.height / 2);
    };
    const accent = [0, 113, 227];
    // Three of eight: filled a quarter of the way along, and not at a half.
    expect(apart(await at('bar', 0.25), accent)).toBeLessThan(9);
    expect(apart(await at('bar', 0.5), accent)).toBeGreaterThan(100);
    expect(apart(await at('done', 0.9), accent)).toBeLessThan(9);
    // In a subtree with another accent, that accent fills it.
    expect(apart(await at('tinted', 0.25), accent)).toBeGreaterThan(100);
    expect(apart(await at('tinted', 0.25), await at('tinted', 0.75))).toBeGreaterThan(100);
  });

  it('is an activity indicator that keeps turning when it has no value', async () => {
    const { page } = await pages.open('progress-indicator');
    const indicator = await box(page, '#activity');
    expect(indicator.width).toBe(indicator.height);
    expect(indicator.width).toBeLessThan(30);
    expect(await style(page, '#activity', 'animation-name')).toBe('progress-indicator-turn');
    // It sits on the line of the words beside it.
    const beside = await box(page, '#beside');
    expect(
      Math.abs(indicator.top + indicator.height / 2 - (beside.top + beside.height / 2)),
    ).toBeLessThan(2);

    // Its spokes are round-ended, and the light glides round them: the spokes'
    // brightness changes within the time the light takes from one to the next.
    expect(await style(page, '#activity', 'clip-path')).toMatch(/^shape\(.* arc to /);
    const fadeAt = (/** @type {number} */ time) =>
      page.locator('#activity').evaluate((indicator, time) => {
        for (const animation of indicator.getAnimations()) {
          animation.pause();
          animation.currentTime = time;
        }
        return getComputedStyle(indicator).backgroundImage;
      }, time);
    expect(await fadeAt(0)).not.toBe(await fadeAt(40));
    expect(await fadeAt(0)).toBe(await fadeAt(800));

    const reduced = await pages.open('progress-indicator', { reducedMotion: 'reduce' });
    expect(await style(reduced.page, '#activity', 'animation-name')).toBe(
      'progress-indicator-turn',
    );
  });

  it('draws its track as an edge and its spokes in the color of text under forced colors', async () => {
    const { page } = await pages.open('progress-indicator', forced);
    expect(await style(page, '#bar', 'border-top-style')).toBe('solid');
    expect(await style(page, '#bar', 'border-top-width')).toBe('1px');
    expect(await style(page, '#activity', 'forced-color-adjust')).toBe('none');
    expect(await style(page, '#activity', 'color')).toBe(await style(page, 'body', 'color'));
    expect(await style(page, '#activity', 'animation-name')).not.toBe('none');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'progress-indicator')).toEqual([]);
  });
});
