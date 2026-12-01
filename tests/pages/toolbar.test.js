import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, desktop, legibility, overflowing, phone, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('a toolbar above a page with its own title', () => {
  it("holds its title back until the page's title has scrolled away", async () => {
    const { page, problems } = await pages.open('toolbar');
    const opacity = () =>
      page.evaluate(() =>
        Number(
          getComputedStyle(/** @type {Element} */ (document.querySelector('.toolbar .title')))
            .opacity,
        ),
      );
    expect(await opacity()).toBe(0);

    await page.evaluate(() => {
      const title = /** @type {Element} */ (document.querySelector('main h1'));
      scrollTo({ top: title.getBoundingClientRect().bottom + scrollY + 8, behavior: 'instant' });
    });
    await page.waitForTimeout(100);
    expect(await opacity()).toBe(1);
    expect(problems).toEqual([]);
  });
});

describe('a toolbar', () => {
  it('draws its edge only once content has scrolled beneath it', async () => {
    const edge = (/** @type {import('playwright').Page} */ page) =>
      page.evaluate(() =>
        Number(
          getComputedStyle(/** @type {Element} */ (document.querySelector('.toolbar')), '::before')
            .opacity,
        ),
      );
    const { page } = await pages.open('toolbar');
    expect(await edge(page)).toBe(0);
    await page.evaluate(() => scrollTo({ top: 200, behavior: 'instant' }));
    await page.waitForTimeout(100);
    expect(await edge(page)).toBe(1);

    // A page too short to scroll has nothing to pass beneath the toolbar.
    const short = await pages.open('toolbar', { viewport: { width: 390, height: 4000 } });
    expect(await edge(short.page)).toBe(0);
  });

  it('leads a back button with a chevron', async () => {
    const { page } = await pages.open('toolbar');
    const chevron = await page.evaluate(() => {
      const style = getComputedStyle(
        /** @type {Element} */ (document.querySelector('.toolbar .back')),
        '::before',
      );
      return { content: style.content, width: Number.parseFloat(style.inlineSize) };
    });
    expect(chevron.content).toBe('""');
    expect(chevron.width).toBeGreaterThan(5);
  });

  it('keeps the items one side holds together on its line, each on glass', async () => {
    const { page } = await pages.open('toolbar');
    const more = await box(page, '#more');
    const done = await box(page, '#done');
    expect(more.right).toBeLessThanOrEqual(done.left);
    expect(done.left - more.right).toBeLessThan(16);
    expect(Math.abs(more.top + more.height / 2 - (done.top + done.height / 2))).toBeLessThan(1);
    expect(more.height).toBeGreaterThanOrEqual(44);
    expect(await style(page, '#more', 'backdrop-filter')).not.toBe('none');
    const side = await box(page, '#trailing');
    expect(side.right).toBeGreaterThan(phone.viewport.width - 24);
  });

  it('cuts a long title short of the items beside it', async () => {
    const { page } = await pages.open('toolbar');
    const title = await box(page, '#title');
    expect(title.left).toBeGreaterThanOrEqual((await box(page, '#back')).right);
    expect(title.right).toBeLessThanOrEqual((await box(page, '#done')).left);

    const clipped = await page.evaluate(() => {
      const title = /** @type {HTMLElement} */ (document.getElementById('title'));
      return title.scrollWidth > title.clientWidth;
    });
    expect(clipped).toBe(true);
  });

  it('keeps its text from growing with the largest text sizes', async () => {
    const { page } = await pages.open('toolbar');
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '53px';
    });
    expect(Number.parseFloat(await style(page, '#done', 'font-size'))).toBeLessThan(24);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'toolbar')).toEqual([]);
  });
});

describe('the key action in a toolbar', () => {
  it('keeps its color where the other items are monochrome', async () => {
    const { page } = await pages.open('toolbar');
    const [key, back] = await page.evaluate(() =>
      ['.prominent', '.back'].map(
        (selector) =>
          getComputedStyle(/** @type {Element} */ (document.querySelector(`.toolbar ${selector}`)))
            .backgroundColor,
      ),
    );
    expect(key).not.toBe(back);
  });

  it.each(
    /** @type {const} */ (['light', 'dark']).flatMap((scheme) =>
      /** @type {const} */ (['no-preference', 'more']).map(
        (contrast) => /** @type {const} */ ([scheme, contrast]),
      ),
    ),
  )(
    'keeps its words legible at rest, under the pointer and pressed, %s with %s contrast',
    async (scheme, contrast) => {
      const { page } = await pages.open('toolbar', { ...desktop, colorScheme: scheme, contrast });
      expect.soft(await legibility(page, '#done'), 'at rest').toBeGreaterThanOrEqual(4.5);
      await page.locator('#done').hover();
      expect.soft(await legibility(page, '#done'), 'under the pointer').toBeGreaterThanOrEqual(4.5);
      await page.mouse.down();
      expect.soft(await legibility(page, '#done'), 'pressed').toBeGreaterThanOrEqual(4.5);
      await page.mouse.move(0, 0);
      await page.mouse.up();
    },
  );
});
