import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { readdirSync } from 'node:fs';
import { phone, startPages, violations } from '#support/pages.js';

/** Every fixture, by its path from the repository root. */
const fixtures = readdirSync('tests/fixtures', { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.html'))
  .map((path) => `tests/fixtures/${path.replaceAll('\\', '/')}`)
  .sort();

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

// A fixture holds a component in the states its tests need, more of them than
// the docs show. Each is checked on its own, so they are checked side by side.
describe.concurrent.each(fixtures)('%s', (path) => {
  for (const scheme of /** @type {const} */ (['light', 'dark'])) {
    for (const contrast of /** @type {const} */ (['no-preference', 'more'])) {
      const which =
        contrast === 'more' ? `${scheme} appearance with more contrast` : `${scheme} appearance`;
      it(`passes the accessibility checker in the ${which}`, async ({ onTestFinished }) => {
        const { page } = await pages.open(
          path,
          { ...phone, colorScheme: scheme, contrast },
          onTestFinished,
        );
        expect(await violations(page, { part: true })).toEqual([]);
      });
    }
  }
});
