import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a pop-up button', () => {
  it('draws its own chevrons at the trailing edge, and keeps the choice clear of them', async () => {
    const { page, problems } = await pages.open('pop-up-button');
    expect(await style(page, '#repeat', 'appearance')).toBe('none');
    expect(await style(page, '#repeat', 'background-image')).toContain('linear-gradient');
    const room = Number.parseFloat(await style(page, '#repeat', 'padding-right'));
    expect(room).toBeGreaterThan(Number.parseFloat(await style(page, '#repeat', 'padding-left')));
    expect(Number.parseFloat(await style(page, '#mirrored', 'padding-left'))).toBe(room);
    expect(problems).toEqual([]);
  });

  it('keeps a long choice inside the width it is given', async () => {
    const { page } = await pages.open('pop-up-button');
    const button = await box(page, '#repeat');
    expect(button.width).toBe(390 - 2 * button.left);
    expect(await style(page, '#repeat', 'text-overflow')).toBe('ellipsis');
  });

  it('sits at the trailing edge of a list row, as wide as its choice, inside the row', async () => {
    const { page } = await pages.open('pop-up-button');
    const row = await box(page, '#row');
    const button = await box(page, '#sort');
    expect(button.width).toBeLessThan(row.width / 2);
    expect(row.right - button.right).toBeLessThan(24);
    expect(row.height).toBe((await box(page, '#plain-row')).height);
    expect(await style(page, '#sort', 'background-color')).toBe('rgba(0, 0, 0, 0)');
  });

  it.each([
    ['a mouse', desktop, 28],
    ['a finger', phone, 44],
  ])(
    'is as tall as a target in a list row, under %s, and leaves the row its height',
    async (_, device, target) => {
      const { page } = await pages.open('pop-up-button', device);
      expect((await box(page, '#sort')).height).toBeGreaterThanOrEqual(target);
      expect((await box(page, '#row')).height).toBe((await box(page, '#plain-row')).height);
    },
  );

  it('stands its focus ring off from the choice in a list row', async () => {
    const { page } = await pages.open('pop-up-button');
    await page.locator('#sort').focus();
    expect(Number.parseFloat(await style(page, '#sort', 'outline-offset'))).toBeGreaterThanOrEqual(
      3,
    );
    await page.locator('#repeat').focus();
    expect(Number.parseFloat(await style(page, '#repeat', 'outline-offset'))).toBeLessThan(0);
  });

  it('leaves a select that shows its choices as a list without chevrons', async () => {
    const { page } = await pages.open('pop-up-button');
    expect(await style(page, '#listbox', 'background-image')).toBe('none');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'pop-up-button')).toEqual([]);
  });
});
