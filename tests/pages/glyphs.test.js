import { readFileSync, readdirSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { apart, box, colorAt, forced, overflowing, startPages } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

const names = readdirSync('glyphs').map((file) => file.replace(/\.svg$/, ''));

/**
 * The color a glyph is painted in: the pixel just inside its leading edge, on
 * its middle line, where every glyph drawn on a filled circle is solid.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 */
async function inkOf(page, selector) {
  const glyph = await box(page, selector);
  return colorAt(
    page,
    Math.round(glyph.left + glyph.width * 0.15),
    Math.round(glyph.top + glyph.height / 2),
  );
}

/**
 * The color of an element's text, as its red, green and blue once painted.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 */
const textOf = (page, selector) =>
  page.locator(selector).evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    context.fillStyle = getComputedStyle(element).color;
    context.fillRect(0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  });

describe('a glyph', () => {
  it.each(names)('%s is one symbol on a 20-point square, with no color of its own', (name) => {
    const file = readFileSync(`glyphs/${name}.svg`, 'utf8');
    expect(file).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 20 20">/);
    expect(file.match(/<symbol id="glyph" viewBox="0 0 20 20">/g)).toHaveLength(1);
    expect(file).toContain('<use href="#glyph" />');
    expect(file).not.toMatch(/\s(fill|stroke|style|class|color)=/);
    expect(file.match(/\sid="/g)).toHaveLength(1);
    expect(file.match(/href="([^"]*)"/g)).toEqual(['href="#glyph"']);
  });

  it('is placed by every glyph file the fixture names, and the fixture names every file', async () => {
    const { page, problems } = await pages.open('glyphs');
    const placed = await page.$$eval('[data-glyph]', (glyphs) =>
      glyphs.map(
        (glyph) => /** @type {HTMLElement} */ (/** @type {unknown} */ (glyph)).dataset.glyph,
      ),
    );
    expect(placed.toSorted((a, b) => String(a).localeCompare(String(b)))).toEqual(
      names.toSorted((a, b) => a.localeCompare(b)),
    );
    expect(problems).toEqual([]);
  });

  it.each(['light', 'dark'])(
    'takes the color of the text it sits with, in the %s appearance',
    async (scheme) => {
      const { page } = await pages.open('glyphs', {
        colorScheme: /** @type {'light' | 'dark'} */ (scheme),
      });
      for (const name of names) {
        const text = await textOf(page, '#placed');
        expect(apart(await inkOf(page, `[data-glyph="${name}"]`), text), name).toBeLessThan(9);
      }
      const link = await textOf(page, '#link');
      expect(apart(await inkOf(page, '#link svg'), link)).toBeLessThan(9);
    },
  );

  it('is as large as the text it sits with', async () => {
    const { page } = await pages.open('glyphs');
    const size = Number.parseFloat(
      await page.locator('#placed').evaluate((p) => getComputedStyle(p).fontSize),
    );
    for (const name of names) {
      expect((await box(page, `[data-glyph="${name}"]`)).height).toBeCloseTo(size * 1.25, 0);
    }
  });

  it('draws itself where it is opened as an image', async () => {
    const { page } = await pages.open('glyphs');
    const drawn = await page.$$eval('img', (images) =>
      images.map((image) => /** @type {HTMLImageElement} */ (image).naturalWidth),
    );
    expect(drawn.every((width) => width > 0)).toBe(true);
  });

  it('takes the color a person has chosen for text under forced colors', async () => {
    const { page } = await pages.open('glyphs', forced);
    const text = await textOf(page, '#placed');
    expect(apart(await inkOf(page, '[data-glyph="check-circle"]'), text)).toBeLessThan(9);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'glyphs')).toEqual([]);
  });
});
