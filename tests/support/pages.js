import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { inflateSync } from 'node:zlib';
import { chromium } from 'playwright';
import { onTestFinished } from 'vite-plus/test';
import { serve } from '#scripts/serve.js';

/** A phone held upright, with a finger for a pointer. */
export const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** A phone on which a person has chosen their own colors for everything. */
export const forced = /** @type {const} */ ({ ...phone, forcedColors: 'active' });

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
     * @param {(close: () => Promise<void>) => void} [finished] The hook of the
     *   test opening the page, which a test running beside others passes itself.
     */
    async open(fixture, options = phone, finished = onTestFinished) {
      const context = await browser.newContext(options);
      // A page closes with its test, so a long file holds only the pages in use.
      try {
        finished(() => context.close());
      } catch {
        // One opened outside a test has no test to close with, and stays until
        // the browser stops.
      }
      const page = await context.newPage();
      /** @type {string[]} */
      const problems = [];
      page.on('console', (message) => {
        if (message.type() === 'error') {
          problems.push(message.text());
        }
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

  // One window, resized: the fixture loads once and is measured at each width.
  const wide = await pages.open(fixture, { viewport: { width: 320, height: 800 } });
  for (const width of [320, 390, 768, 1280]) {
    await wide.page.setViewportSize({ width, height: 800 });
    if (await overflows(wide.page)) {
      found.push(`${width}px wide`);
    }
  }
  await wide.context.close();
  // One phone, with its text made larger and larger.
  const phone = await pages.open(fixture);
  for (const size of [34, 53]) {
    await phone.page.evaluate((size) => {
      document.documentElement.style.fontSize = `${size}px`;
    }, size);
    if (await overflows(phone.page)) {
      found.push(`text at ${size}px`);
    }
  }
  await phone.context.close();
  return found;
}

/**
 * Drag one finger vertically from a point, through the browser's own input
 * pipeline, and hold it there. `move` takes the held finger to another distance
 * from the point, and `release` lifts it.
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
  return {
    move: (/** @type {number} */ to) => touch('touchMove', from.y + to),
    release: () => touch('touchEnd'),
  };
}

/**
 * The color at a point of the page as the browser painted it: the one pixel of
 * a screenshot, as its red, green and blue.
 *
 * @param {import('playwright').Page} page
 * @param {number} x
 * @param {number} y
 */
export async function colorAt(page, x, y) {
  const shot = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  // A PNG holds its pixels deflated, in chunks named IDAT; each row opens with
  // one byte that says how it is filtered, and a single pixel is never filtered
  // against a neighbor.
  const data = [];
  for (let at = 8; at < shot.length;) {
    const length = shot.readUInt32BE(at);
    if (shot.toString('latin1', at + 4, at + 8) === 'IDAT') {
      data.push(shot.subarray(at + 8, at + 8 + length));
    }
    at += 12 + length;
  }
  const [, red = 0, green = 0, blue = 0] = inflateSync(Buffer.concat(data));
  return [red, green, blue];
}

/** How far apart two colors are, summed over red, green and blue. */
export const apart = (/** @type {number[]} */ one, /** @type {number[]} */ other) =>
  one.reduce((sum, part, index) => sum + Math.abs(part - (other[index] ?? 0)), 0);

/** The accessibility checker's own source, read once. */
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/**
 * The checker's rules about a whole page: its landmarks, its first heading and
 * its skip link. A fixture is a piece of a page, and is not held to them.
 */
const OF_A_PAGE = [
  'landmark-banner-is-top-level',
  'landmark-complementary-is-top-level',
  'landmark-contentinfo-is-top-level',
  'landmark-main-is-top-level',
  'landmark-no-duplicate-banner',
  'landmark-no-duplicate-contentinfo',
  'landmark-no-duplicate-main',
  'landmark-one-main',
  'landmark-unique',
  'page-has-heading-one',
  'region',
  'skip-link',
];

/**
 * Run the accessibility checker over a page and name what it finds: each rule
 * broken, with the first element that breaks it and why. A page it passes
 * returns none. The checker is handed to the page by the driver, which the
 * page's security policy does not govern. A fixture is checked as `part` of a
 * page, without the rules that are about a whole one.
 *
 * @param {import('playwright').Page} page
 * @param {{ part?: boolean }} [options]
 * @returns {Promise<string[]>}
 */
export async function violations(page, { part = false } = {}) {
  await page.evaluate(axe);
  return page.evaluate(
    async (skipped) => {
      const { violations } = await /** @type {any} */ (window).axe.run(document, {
        resultTypes: ['violations'],
        rules: Object.fromEntries(skipped.map((rule) => [rule, { enabled: false }])),
      });
      return violations.map(
        (/** @type {any} */ found) =>
          `${found.id}: ${found.nodes[0].target.join(' ')} (${found.nodes[0].any[0]?.message ?? found.help})`,
      );
    },
    part ? OF_A_PAGE : [],
  );
}

/**
 * Measure every piece of text in a presentation against what it is painted on,
 * over a white page and over a black one, the two ends of whatever a page can
 * put beneath it. The page is dimmed by the presentation's backdrop, then
 * covered by its surface and each translucent fill between it and the text.
 * Text that falls short of 4.5:1 is named, with its ratio and the page beneath.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector The open presentation.
 * @returns {Promise<string[]>}
 */
export async function illegibleOverAnyPage(page, selector) {
  // Wait for the presentation's own arrival, and nothing that never ends or that
  // follows scrolling.
  await page.locator(selector).evaluate((presentation) =>
    Promise.all(
      presentation
        .getAnimations({ subtree: true })
        .filter(
          ({ effect, timeline }) =>
            timeline === document.timeline && effect?.getComputedTiming().endTime !== Infinity,
        )
        .map(({ finished }) => finished),
    ),
  );
  return page.locator(selector).evaluate((presentation) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = /** @type {CanvasRenderingContext2D} */ (
      canvas.getContext('2d', { willReadFrequently: true })
    );
    /** Lay colors over one another and read the pixel they make. */
    const paint = (/** @type {string[]} */ ...colors) => {
      context.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = (/** @type {number[]} */ rgb) =>
      rgb
        .map((value) => {
          const part = value / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        })
        .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
    const ratio = (/** @type {number[]} */ one, /** @type {number[]} */ other) => {
      const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    };
    const backdrop = getComputedStyle(presentation, '::backdrop').backgroundColor;
    const failures = [];
    for (const element of [presentation, ...presentation.querySelectorAll('*')]) {
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent?.trim())
        .join(' ')
        .trim();
      if (!text || !element.checkVisibility({ visibilityProperty: true })) {
        continue;
      }
      /** The fills from the presentation's surface in to the text. */
      const fills = [];
      for (let at = /** @type {Element | null} */ (element); at; at = at.parentElement) {
        fills.unshift(getComputedStyle(at).backgroundColor);
        if (at === presentation) {
          break;
        }
      }
      for (const beneath of ['#fff', '#000']) {
        const ground = paint(beneath, backdrop, ...fills);
        const ink = paint(beneath, backdrop, ...fills, getComputedStyle(element).color);
        const measured = ratio(ink, ground);
        if (measured < 4.5) {
          failures.push(`${text} over ${beneath}: ${measured.toFixed(2)}`);
        }
      }
    }
    return failures;
  });
}

/**
 * The contrast of a filled control's words with its own opaque fill, once any
 * change of its fill has finished.
 *
 * @param {import('playwright').Page} page
 * @param {string} selector
 */
export async function legibility(page, selector) {
  const control = page.locator(selector);
  await control.evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
  return control.evaluate((element) => {
    // A mixed color reads back as `color(srgb …)`, its parts from 0 to 1.
    const luminance = (/** @type {string} */ color) =>
      (color.match(/[\d.]+/g) ?? [])
        .slice(0, 3)
        .map((value) => {
          const part = color.startsWith('color(') ? Number(value) : Number(value) / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        })
        .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
    const { color, backgroundColor } = getComputedStyle(element);
    const [light, dark] = [luminance(color), luminance(backgroundColor)].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
  });
}
