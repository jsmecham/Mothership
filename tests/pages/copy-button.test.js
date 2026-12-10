import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { box, overflowing, startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

/** Open the fixture in a browser that lets a page read and write the clipboard. */
async function open() {
  const opened = await pages.open('copy-button');
  await opened.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await opened.page.waitForFunction(() => customElements.get('copy-button'));
  return opened;
}

/** Whether a copy button is in the state `copied`. */
const copied = (/** @type {import('playwright').Page} */ page, /** @type {string} */ id) =>
  page.locator(`#${id}`).evaluate((element) => element.matches(':state(copied)'));

describe('a copy button', () => {
  it('copies the text of the element it names, and says so for a moment', async () => {
    const { page, problems } = await open();
    await page.evaluate(() => {
      const element = /** @type {any} */ (customElements.get('copy-button'));
      // Long enough to be seen on a busy machine, short enough to wait out.
      element.acknowledged = 800;
    });
    expect(await page.locator('#said').isVisible()).toBe(false);
    await page.getByRole('button', { name: 'Copy Link' }).click();
    await expect.poll(() => copied(page, 'for')).toBe(true);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'https://example.com/lists/today',
    );
    expect(await page.locator('#said').isVisible()).toBe(true);
    // The moment passes, and the button is as it was.
    await expect.poll(() => copied(page, 'for'), { timeout: 5000 }).toBe(false);
    expect(await page.locator('#said').isVisible()).toBe(false);
    expect(problems).toEqual([]);
  });

  it('copies a value of its own where it names no element', async () => {
    const { page } = await open();
    await page.locator('#value button').click();
    await expect.poll(() => copied(page, 'value')).toBe(true);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('A value of its own');
  });

  it('marks its button with a check while it is copied, at the same height', async () => {
    const { page } = await open();
    const mark = () =>
      page.evaluate(() => {
        const button = /** @type {Element} */ (document.querySelector('#value button'));
        return getComputedStyle(button, '::before').content;
      });
    const height = (await box(page, '#value button')).height;
    expect(await mark()).toBe('none');
    await page.locator('#value button').click();
    await expect.poll(mark).not.toBe('none');
    expect((await box(page, '#value button')).height).toBe(height);
    expect(height).toBe((await box(page, '#plain')).height);
  });

  it("copies the block of code it comes before, from that block's top trailing corner", async () => {
    const { page } = await open();
    const block = await box(page, '#block');
    const button = await box(page, '#code button');
    // Over the corner, and taking no room of its own.
    expect(button.top).toBeGreaterThanOrEqual(block.top);
    expect(button.bottom).toBeLessThanOrEqual(block.bottom + 1);
    expect(block.right - button.right).toBeLessThan(16);
    expect((await box(page, '#code')).height).toBe(0);
    expect(button.width).toBe(button.height);

    await page.getByRole('button', { name: 'Copy', exact: true }).last().click();
    await expect.poll(() => copied(page, 'code')).toBe(true);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'npm install mothership',
    );
  });

  it('keeps the words that say so out of sight, for a screen reader alone', async () => {
    const { page } = await open();
    await page.getByRole('button', { name: 'Copy Link' }).click();
    await expect.poll(() => page.locator('#said').getAttribute('hidden')).toBeNull();
    const said = await box(page, '#said');
    expect(said.width).toBeLessThanOrEqual(1);
    expect(said.height).toBeLessThanOrEqual(1);
  });

  it('is not shown until it can copy', async () => {
    const { page } = await pages.open('copy-button', { javaScriptEnabled: false });
    expect(await style(page, '#for', 'display')).toBe('none');
  });

  it('leaves the state `copied` behind as it leaves the page', async () => {
    const { page } = await open();
    await page.locator('#value button').click();
    await expect.poll(() => copied(page, 'value')).toBe(true);
    const moved = await page.locator('#value').evaluate((element) => {
      element.remove();
      document.body.append(element);
      return {
        copied: element.matches(':state(copied)'),
        said: [...element.querySelectorAll('[role="status"]')].some(
          (status) => !(/** @type {HTMLElement} */ (status).hidden),
        ),
      };
    });
    expect(moved).toEqual({ copied: false, said: false });
  });

  it('registers under its name only once', async () => {
    const { page, problems } = await open();
    await page.evaluate(() => {
      /** @type {any} */ (customElements.get('copy-button')).define();
    });
    expect(problems).toEqual([]);
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, 'copy-button')).toEqual([]);
  });
});
