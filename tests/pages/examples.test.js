import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { readFileSync } from 'node:fs';
import { startPages, style } from '#support/pages.js';

/** @type {Awaited<ReturnType<typeof startPages>>} */
let pages;

beforeAll(async () => {
  pages = await startPages();
});

afterAll(() => pages.stop());

describe('the Reminders example', () => {
  it('has a page in the docs that shows the markup, styles and JavaScript it runs', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replace(/\s+/g, ' ').replace(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/examples/reminders.html').match(
          new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`),
        ) ?? [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    const [, body = ''] =
      read('docs/examples/reminders/today.html').match(
        /(<header class="toolbar">[\s\S]*<\/dialog>)\s*<\/body>/,
      ) ?? [];

    expect(body).not.toBe('');
    expect(shape(shown('reminders-markup'))).toBe(shape(body));
    expect(shown('reminders-styles').trim()).toBe(
      read('docs/examples/reminders/reminders.css').trim(),
    );
    expect(shown('reminders-javascript').trim()).toBe(
      read('docs/examples/reminders/reminders.js').trim(),
    );
  });

  it('opens from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/reminders.html');
    await page.getByRole('link', { name: 'Open Reminders' }).click();
    await page.waitForURL('**/examples/reminders/index.html');
  });

  const home = 'docs/examples/reminders/index.html';

  it('opens a list and returns by the back button, which names where it leads', async () => {
    const { page, problems } = await pages.open(home);
    await page.getByRole('link', { name: 'Today' }).click();
    await page.waitForURL('**/today.html');
    const back = page.locator('.toolbar .back');
    await expect.poll(() => back.textContent()).toBe('Lists');

    const index = () => page.evaluate(() => navigation.currentEntry?.index);
    const before = Number(await index());
    await back.click();
    await page.waitForURL('**/index.html');
    expect(await index()).toBe(before - 1);
    // A browser may reveal a page without the transition it was offered, and
    // says so; the move itself still happens.
    expect(problems.filter((problem) => !problem.includes('Transition was aborted'))).toEqual([]);
  });

  it('adds a reminder named in its sheet, above those that matter less', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    await page.getByRole('button', { name: 'New Reminder' }).click();
    await page.getByRole('textbox', { name: 'Title' }).fill('Water the plants');
    await page.getByRole('radio', { name: 'Medium' }).check();
    await page.getByRole('button', { name: 'Add' }).click();
    await expect
      .poll(() => page.locator('#reminders li').nth(1).textContent())
      .toContain('Water the plants');
    await expect.poll(() => page.locator('#reminders-status').textContent()).toBe('2 of 5 done');
    // The sheet leaves with its own motion before it closes.
    await expect.poll(() => page.locator('dialog[open]').count()).toBe(0);
  });

  it('hides the completed reminders, and clears them', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const showing = () => page.locator('#reminders li:not([hidden])').count();
    await page.getByRole('switch', { name: 'Hide completed' }).check();
    await expect.poll(showing).toBe(2);
    await page.getByRole('switch', { name: 'Hide completed' }).uncheck();
    await expect.poll(showing).toBe(4);
    await page.getByRole('button', { name: 'Clear Completed' }).click();
    await expect.poll(() => page.locator('#reminders li').count()).toBe(2);
    await expect.poll(() => page.locator('#reminders-status').textContent()).toBe('0 of 2 done');
  });

  it('says so when a list has nothing left to show', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const left = page.locator('#reminders input:not(:checked)');
    while (await left.count()) await left.first().check();
    await page.getByRole('switch', { name: 'Hide completed' }).check();
    await expect.poll(() => page.locator('#reminders-empty').isVisible()).toBe(true);
    expect(await page.locator('#reminders-none-found').isVisible()).toBe(false);
    expect(await page.locator('#reminders-empty h2').textContent()).toBe('Nothing to Do');
  });

  it('searches its reminders as a person types', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const showing = () => page.locator('#reminders li:not([hidden])').allTextContents();
    await page.getByRole('searchbox', { name: 'Search' }).fill('pricing');
    await expect.poll(async () => (await showing()).length).toBe(1);
    expect((await showing())[0]).toContain('Review the pricing page');
    await page.getByRole('searchbox', { name: 'Search' }).fill('nothing like this');
    await expect.poll(() => page.locator('#reminders-none-found').isVisible()).toBe(true);
    expect(await page.locator('#reminders-empty').isVisible()).toBe(false);
    await page.getByRole('searchbox', { name: 'Search' }).fill('');
    await expect.poll(async () => (await showing()).length).toBe(4);
  });

  it.each(['index.html', 'today.html', 'groceries.html'])(
    'can be installed as an app from %s',
    async (name) => {
      const { page, problems } = await pages.open(`docs/examples/reminders/${name}`);
      const url = await page
        .locator('link[rel="manifest"]')
        .evaluate((link) => /** @type {HTMLLinkElement} */ (link).href);
      // Asked for from outside the page, whose policy lets it fetch nothing.
      const response = await page.request.get(url);
      const manifest = {
        url,
        type: response.headers()['content-type'],
        ...(await response.json()),
      };
      expect(manifest.type).toBe('application/manifest+json');
      expect(manifest.display).toBe('standalone');
      expect(manifest.name).toBe('Reminders');
      // It opens at the example's first page, and holds every page of the example.
      expect(new URL(manifest.start_url, manifest.url).pathname).toMatch(
        /\/examples\/reminders\/index\.html$/,
      );
      expect(page.url().startsWith(new URL(manifest.scope, manifest.url).href)).toBe(true);
      for (const icon of manifest.icons) {
        const response = await page.request.get(new URL(icon.src, manifest.url).href);
        expect(response.status(), icon.src).toBe(200);
        expect(response.headers()['content-type'], icon.src).toContain(icon.type);
      }
      expect(problems).toEqual([]);
    },
  );

  it.each(/** @type {const} */ (['light', 'dark']))(
    "gives the window's frame the color of the page in the %s appearance",
    async (colorScheme) => {
      const { page } = await pages.open(home, { colorScheme });
      const color = await page.evaluate(() => {
        const meta = [...document.querySelectorAll('meta[name="theme-color"]')].find(
          (meta) => matchMedia(meta.getAttribute('media') ?? '').matches,
        );
        // The browser's own reading of the color the page names.
        const probe = document.createElement('span');
        probe.style.color = meta?.getAttribute('content') ?? '';
        document.body.append(probe);
        return getComputedStyle(probe).color;
      });
      expect(color).toBe(await style(page, 'body', 'background-color'));
    },
  );

  it('leads back to the examples from its first page', async () => {
    const { page } = await pages.open(home);
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/docs/examples/index.html');
  });
});

describe('the Settings example', () => {
  const app = 'docs/examples/settings/index.html';

  it('has a page in the docs that shows the markup and JavaScript it runs', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replace(/\s+/g, ' ').replace(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/examples/settings.html').match(
          new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`),
        ) ?? [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    const [, body = ''] =
      read(app).match(/(<header class="toolbar">[\s\S]*<\/main>)\s*<\/body>/) ?? [];

    expect(body).not.toBe('');
    expect(shape(shown('settings-markup'))).toBe(shape(body));
    expect(shown('settings-javascript').trim()).toBe(
      read('docs/examples/settings/settings.js').trim(),
    );
  });

  it('opens from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/settings.html');
    await page.getByRole('link', { name: 'Open Settings' }).click();
    await page.waitForURL('**/examples/settings/index.html');
  });

  it('leads back to the examples', async () => {
    const { page } = await pages.open(app);
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/docs/examples/index.html');
  });

  it('applies the appearance and the accent as they are chosen', async () => {
    const { page, problems } = await pages.open(app);
    const ground = () => style(page, 'body', 'background-color');
    const light = await ground();
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect.poll(ground).not.toBe(light);
    await page.getByRole('radio', { name: 'Light' }).check();
    await expect.poll(ground).toBe(light);

    const accent = () => style(page, 'body', '--accent');
    const blue = await accent();
    await page.getByRole('combobox', { name: 'Accent' }).selectOption('Green');
    await expect.poll(accent).not.toBe(blue);
    await page.getByRole('combobox', { name: 'Accent' }).selectOption('Blue');
    await expect.poll(accent).toBe(blue);
    expect(problems).toEqual([]);
  });

  it('sets the size of the text as its slider moves', async () => {
    const { page } = await pages.open(app);
    const size = () => style(page, 'h1', 'font-size');
    const before = parseFloat(await size());
    await page.getByRole('slider', { name: 'Text size' }).fill('22');
    await expect.poll(async () => parseFloat(await size())).toBeGreaterThan(before);
  });

  it('keeps its advanced settings behind a disclosure control', async () => {
    const { page } = await pages.open(app);
    const kept = page.getByRole('combobox', { name: 'Keep completed reminders' });
    expect(await kept.isVisible()).toBe(false);
    await page.getByText('Advanced', { exact: true }).click();
    await expect.poll(() => kept.isVisible()).toBe(true);
  });

  it('turns off what depends on a switch that is off', async () => {
    const { page } = await pages.open(app);
    await page.getByRole('switch', { name: 'Allow notifications' }).uncheck();
    await expect.poll(() => page.locator('[name="summary"]').isDisabled()).toBe(true);
    await expect.poll(() => page.locator('[name="sound"]').isDisabled()).toBe(true);
  });
});

describe('the Storage example', () => {
  const app = 'docs/examples/storage/index.html';

  it('has a page in the docs that shows the markup it is made of', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replace(/\s+/g, ' ').replace(/\s*([<>])\s*/g, '$1');
    const [, shown = ''] =
      read('docs/examples/storage.html').match(
        /<code id="storage-markup"[^>]*>([\s\S]*?)<\/code>/,
      ) ?? [];
    const [, body = ''] =
      read(app).match(/(<header class="toolbar">[\s\S]*<\/main>)\s*<\/body>/) ?? [];

    expect(body).not.toBe('');
    expect(
      shape(shown.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')),
    ).toBe(shape(body));
  });

  it('opens from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/storage.html');
    await page.getByRole('link', { name: 'Open Storage' }).click();
    await page.waitForURL('**/examples/storage/index.html');
  });

  it('leads back to the examples', async () => {
    const { page } = await pages.open(app);
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/docs/examples/index.html');
  });

  it('reports with the status components, each in its place', async () => {
    const { page, problems } = await pages.open(app);
    await page.waitForFunction(() => customElements.get('copy-button'));
    for (const part of [
      '.notice',
      'meter',
      '.box',
      'table',
      'progress[value]',
      'progress:not([value])',
      '.badge',
    ]) {
      expect(await page.locator(part).first().isVisible(), part).toBe(true);
    }
    expect(await page.locator('.empty copy-button button').isVisible()).toBe(true);
    expect(problems).toEqual([]);
  });
});
