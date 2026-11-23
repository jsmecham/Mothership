import { chromium } from 'playwright';
import { serve } from '#scripts/serve.js';

/** A phone held upright, with a finger for a pointer. */
export const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** A desktop window, with a mouse for a pointer. */
export const desktop = { viewport: { width: 1100, height: 800 } };

/**
 * Start a browser and a server of the repository's files as they are on disk.
 * `open` loads a fixture in a fresh context and fails the test's expectations on
 * `problems` if the page reported an error or broke the content security policy.
 */
export async function startPages() {
  const server = await serve(process.cwd());
  const browser = await chromium.launch();

  return {
    /**
     * @param {string} fixture
     * @param {import('playwright').BrowserContextOptions} [options]
     */
    async open(fixture, options = phone) {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      /** @type {string[]} */
      const problems = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      // A fixture is named; any other page is given by its path.
      const path = fixture.endsWith('.html') ? fixture : `tests/fixtures/${fixture}.html`;
      await page.goto(`${server.url}/${path}`);
      return { context, page, problems };
    },
    async stop() {
      await browser.close();
      await server.close();
    },
  };
}

/**
 * Read a computed style of the first element matching a selector.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {string} property
 */
export function style(page, selector, property) {
  return page.evaluate(
    ({ selector, property }) => {
      const element = /** @type {Element} */ (document.querySelector(selector));
      return getComputedStyle(element).getPropertyValue(property);
    },
    { selector, property },
  );
}

/**
 * The box of an element, or of the text inside it when `text` is set.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {{ text?: boolean }} [options]
 */
export function box(page, selector, { text = false } = {}) {
  return page.evaluate(
    ({ selector, text }) => {
      const element = /** @type {Element} */ (document.querySelector(selector));
      let rect = element.getBoundingClientRect();
      if (text) {
        const range = document.createRange();
        range.selectNodeContents(element);
        rect = range.getBoundingClientRect();
      }
      return {
        left: Math.round(rect.left * 10) / 10,
        right: Math.round(rect.right * 10) / 10,
        top: Math.round(rect.top * 10) / 10,
        bottom: Math.round(rect.bottom * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
      };
    },
    { selector, text },
  );
}

/**
 * The conditions under which a fixture grows wider than its viewport: each
 * width from a small phone to a desktop window, then a phone at twice the
 * default text size and at the largest Dynamic Type size. A fixture that fits
 * returns none.
 *
 * @param {Awaited<ReturnType<typeof startPages>>} pages
 * @param {string} fixture
 */
export async function overflowing(pages, fixture) {
  /** @param {import('playwright').Page} page */
  const overflows = (page) =>
    page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth > root.clientWidth;
    });
  /** @type {string[]} */
  const found = [];

  for (const width of [320, 390, 768, 1280]) {
    const { context, page } = await pages.open(fixture, { viewport: { width, height: 800 } });
    if (await overflows(page)) found.push(`${width}px wide`);
    await context.close();
  }
  for (const size of [34, 53]) {
    const { context, page } = await pages.open(fixture);
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = `${size}px`;
    }, size);
    if (await overflows(page)) found.push(`text at ${size}px`);
    await context.close();
  }
  return found;
}

/**
 * Drag one finger vertically from a point, through the browser's own input
 * pipeline, and hold it there. `release` lifts the finger.
 *
 * @param {import('playwright').Page} page
 * @param {{ x: number, y: number }} from
 * @param {number} by Pixels to travel; negative is upward.
 */
export async function drag(page, from, by) {
  const client = await page.context().newCDPSession(page);
  /**
   * @param {'touchStart' | 'touchMove' | 'touchEnd'} type
   * @param {number} [y]
   */
  const touch = (type, y) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: y === undefined ? [] : [{ x: from.x, y }],
    });

  await touch('touchStart', from.y);
  for (let step = 1; step <= 12; step++) {
    await touch('touchMove', from.y + (by * step) / 12);
    await page.waitForTimeout(16);
  }
  // A pause before lifting, so the release is a drag and not a flick.
  await page.waitForTimeout(120);
  return { release: () => touch('touchEnd') };
}
