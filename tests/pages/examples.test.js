import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { readdirSync, readFileSync } from 'node:fs';
import { desktop, drag, overflowing, phone, startPages, style } from '#support/pages.js';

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
      html.replaceAll(/\s+/g, ' ').replaceAll(/\s*([<>])\s*/g, '$1');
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
  });

  it('clears the completed reminders from its More menu, once an alert has been answered', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const count = () => page.locator('#reminders li').count();
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: 'Clear Completed…' }).click();
    // The alert takes the menu's place, and Cancel leaves the list as it was.
    await expect.poll(() => page.locator('#list-actions').isVisible()).toBe(false);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    expect(await count()).toBe(4);

    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: 'Clear Completed…' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Clear' }).click();
    await expect.poll(count).toBe(2);
    await expect.poll(() => page.locator('#reminders-status').textContent()).toBe('0 of 2 done');
    // With nothing completed there is nothing to clear.
    await page.getByRole('button', { name: 'More' }).click();
    expect(await page.getByRole('menuitem', { name: 'Clear Completed…' }).isDisabled()).toBe(true);
  });

  it('completes every reminder from its More menu', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: 'Complete All' }).click();
    await expect.poll(() => page.locator('#reminders-status').textContent()).toBe('4 of 4 done');
    await expect.poll(() => page.locator('#list-actions').isVisible()).toBe(false);
  });

  it('asks before it throws away a reminder that has been named', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const sheet = page.locator('#new-reminder');
    const open = () => sheet.evaluate((dialog) => /** @type {HTMLDialogElement} */ (dialog).open);
    // An empty sheet has nothing to lose, and goes at once.
    await page.getByRole('button', { name: 'New Reminder' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(open).toBe(false);

    await page.getByRole('button', { name: 'New Reminder' }).click();
    await page.locator('#reminder-name').fill('Call the printer');
    await page.keyboard.press('Escape');
    const discard = page.getByRole('button', { name: 'Discard Reminder' });
    await expect.poll(() => discard.isVisible()).toBe(true);
    expect(await open()).toBe(true);
    // Putting the action sheet away keeps the sheet and what was typed.
    await page.keyboard.press('Escape');
    await expect.poll(() => discard.isVisible()).toBe(false);
    expect(await open()).toBe(true);
    expect(await page.locator('#reminder-name').inputValue()).toBe('Call the printer');

    await page.getByRole('button', { name: 'Cancel' }).click();
    await discard.click();
    await expect.poll(open).toBe(false);
    expect(await page.locator('#reminders li').count()).toBe(4);
    expect(await page.locator('#reminder-name').inputValue()).toBe('');
  });

  it('says so when a list has nothing left to show', async () => {
    const { page } = await pages.open('docs/examples/reminders/today.html');
    const left = page.locator('#reminders input:not(:checked)');
    while (await left.count()) {
      await left.first().check();
    }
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

  it('refreshes a list pulled down from its top, or from its More menu', async () => {
    const { page, problems } = await pages.open('docs/examples/reminders/today.html');
    const refreshing = () =>
      page
        .locator('#reminders-refresh')
        .evaluate((control) => control.matches(':state(refreshing)'));
    const pull = await drag(page, { x: 195, y: 300 }, 400);
    expect(await refreshing()).toBe(true);
    await pull.release();
    await expect.poll(refreshing, { timeout: 5000 }).toBe(false);

    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: 'Refresh' }).click();
    expect(await refreshing()).toBe(true);
    await expect.poll(refreshing, { timeout: 5000 }).toBe(false);
    expect(problems).toEqual([]);
  });

  it('charts the open and completed reminders of each list on the page of lists', async () => {
    const { page, problems } = await pages.open(home);
    const chart = page.getByRole('img', { name: 'Reminders by list' });
    await expect.poll(() => page.locator('#lists-chart .chart rect').count()).toBeGreaterThan(0);
    expect(await chart.count()).toBe(1);
    await page.getByText('Table of reminders by list').click();
    await expect
      .poll(() => page.locator('#lists-chart table tbody th').allTextContents())
      .toEqual(['Today', 'Groceries']);
    expect(problems).toEqual([]);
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

  it("says what its toolbar's buttons do in tooltips, which give way to its menu", async () => {
    const { page, problems } = await pages.open('docs/examples/reminders/today.html', desktop);
    /** @param {string} id */
    const open = (id) =>
      page.locator(`#${id}`).evaluate((tooltip) => tooltip.matches(':popover-open'));
    await page.getByRole('button', { name: 'New Reminder' }).hover();
    await expect.poll(() => open('new-reminder-tooltip')).toBe(true);
    await page.getByRole('button', { name: 'More' }).hover();
    await expect.poll(() => open('more-tooltip')).toBe(true);
    expect(await open('new-reminder-tooltip')).toBe(false);
    await page.getByRole('button', { name: 'More' }).click();
    expect(await open('more-tooltip')).toBe(false);
    expect(
      await page.locator('#list-actions').evaluate((menu) => menu.matches(':popover-open')),
    ).toBe(true);
    expect(problems).toEqual([]);
  });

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
      html.replaceAll(/\s+/g, ' ').replaceAll(/\s*([<>])\s*/g, '$1');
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
    const before = Number.parseFloat(await size());
    await page.getByRole('slider', { name: 'Text size' }).fill('22');
    await expect.poll(async () => Number.parseFloat(await size())).toBeGreaterThan(before);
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

describe('the Account example', () => {
  const signIn = 'docs/examples/account/sign-in.html';

  it('has a page in the docs that shows the markup and JavaScript it runs', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replaceAll(/\s+/g, ' ').replaceAll(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/examples/account.html').match(
          new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`),
        ) ?? [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    /** A page's own markup, from its toolbar to the last thing in its body. */
    const body = (/** @type {string} */ path) =>
      (
        read(path).match(/(<header class="toolbar">[\s\S]*<\/(?:main|dialog)>)\s*<\/body>/) ?? []
      )[1] ?? '';

    expect(body(signIn)).not.toBe('');
    expect(shape(shown('account-sign-in'))).toBe(shape(body(signIn)));
    expect(shape(shown('account-markup'))).toBe(shape(body('docs/examples/account/index.html')));
    expect(shown('account-javascript').trim()).toBe(
      read('docs/examples/account/account.js').trim(),
    );
  });

  it('changes the name in a sheet that its Name row opens', async () => {
    const { page, problems } = await pages.open('docs/examples/account/index.html');
    const row = page.getByRole('button', { name: /^Name/ });
    expect(await row.getAttribute('aria-haspopup')).toBe('dialog');
    await row.click();
    const sheet = page.locator('#change-name');
    const open = () => sheet.evaluate((dialog) => /** @type {HTMLDialogElement} */ (dialog).open);
    await expect.poll(open).toBe(true);
    expect(await page.getByRole('dialog', { name: 'Name' }).count()).toBe(1);
    const field = sheet.getByRole('textbox', { name: 'Name' });
    expect(await field.inputValue()).toBe('Taylor Reyes');
    await field.fill('Sam Okafor');
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect.poll(open).toBe(false);
    expect(await page.locator('#account-name').textContent()).toBe('Sam Okafor');
    await row.click();
    await expect.poll(() => field.inputValue()).toBe('Sam Okafor');
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(open).toBe(false);
    expect(await page.locator('#account-name').textContent()).toBe('Sam Okafor');
    expect(problems).toEqual([]);
  });

  it('opens at its page to sign in from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/account.html');
    await page.getByRole('link', { name: 'Open Account' }).click();
    await page.waitForURL('**/examples/account/sign-in.html');
  });

  it('names what each field holds, so a password manager can fill and keep it', async () => {
    const { page, problems } = await pages.open(signIn);
    const completes = (/** @type {string} */ id) => page.locator(id).getAttribute('autocomplete');
    expect(await completes('#email')).toBe('username');
    expect(await completes('#password')).toBe('current-password');
    await page.getByRole('link', { name: 'Create an Account' }).click();
    await page.waitForURL('**/account/create.html');
    expect(await completes('#name')).toBe('name');
    expect(await completes('#password')).toBe('new-password');
    expect(problems).toEqual([]);
  });

  it('holds back a form the browser finds wanting', async () => {
    const { page } = await pages.open(signIn);
    await page.locator('#email').fill('not an address');
    await page.locator('#password').fill('long enough');
    await page.getByRole('button', { name: 'Sign In' }).click();
    expect(await page.locator('#email').evaluate((field) => field.matches(':user-invalid'))).toBe(
      true,
    );
    expect(await page.getByRole('button', { name: 'Sign In' }).getAttribute('aria-busy')).toBe(
      null,
    );
  });

  it('is busy while it waits, and says so beneath the password when it is refused', async () => {
    const { page } = await pages.open(signIn);
    const button = page.getByRole('button', { name: 'Sign In' });
    const error = page.locator('#password-error');
    expect(await error.isVisible()).toBe(false);
    await page.locator('#email').fill('sam@example.com');
    await page.locator('#password').fill('short');
    await button.click();
    expect(await button.getAttribute('aria-busy')).toBe('true');
    await expect.poll(() => error.isVisible()).toBe(true);
    expect(await button.getAttribute('aria-busy')).toBe(null);
    expect(await page.locator('#password').getAttribute('aria-invalid')).toBe('true');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('password');
    // The error goes as soon as the password is changed.
    await page.locator('#password').pressSequentially('er');
    expect(await error.isVisible()).toBe(false);
    expect(await page.locator('#password').getAttribute('aria-invalid')).toBe(null);
  });

  it('signs in to the account, and signs out of it', async () => {
    const { page } = await pages.open(signIn);
    await page.locator('#email').fill('sam@example.com');
    await page.locator('#password').fill('long enough');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/account/index.html');
    expect(await page.locator('#account-email').textContent()).toBe('sam@example.com');
    await page.getByRole('link', { name: 'Sign Out' }).click();
    await page.waitForURL('**/account/sign-in.html');
    await page.goto(page.url().replace('sign-in.html', 'index.html'));
    expect(await page.locator('#account-email').textContent()).toBe('taylor@example.com');
  });

  it('creates an account under the name given, and deletes it once an alert is answered', async () => {
    const { page } = await pages.open('docs/examples/account/create.html');
    await page.locator('#name').fill('Sam Okafor');
    await page.locator('#email').fill('sam@example.com');
    await page.locator('#password').fill('long enough');
    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.waitForURL('**/account/index.html');
    expect(await page.locator('#account-name').textContent()).toBe('Sam Okafor');

    await page.getByRole('button', { name: 'Delete Account…' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    expect(page.url()).toMatch(/account\/index\.html$/);
    await page.getByRole('button', { name: 'Delete Account…' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await page.waitForURL('**/account/sign-in.html');
  });

  it('fits narrow and wide viewports, and the largest text sizes', async () => {
    expect(await overflowing(pages, signIn)).toEqual([]);
    expect(await overflowing(pages, 'docs/examples/account/create.html')).toEqual([]);
    expect(await overflowing(pages, 'docs/examples/account/index.html')).toEqual([]);
  });
});

describe('the Storage example', () => {
  const app = 'docs/examples/storage/index.html';

  it('has a page in the docs that shows the markup, styles and JavaScript it runs', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replaceAll(/\s+/g, ' ').replaceAll(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/examples/storage.html').match(
          new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`),
        ) ?? [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    const [, body = ''] =
      read(app).match(/(<header class="toolbar">[\s\S]*<\/div>)\s*<\/body>/) ?? [];

    expect(body).not.toBe('');
    expect(shape(shown('storage-markup'))).toBe(shape(body));
    expect(shown('storage-styles').trim()).toBe(read('docs/examples/storage/storage.css').trim());
    expect(shown('storage-javascript').trim()).toBe(
      read('docs/examples/storage/storage.js').trim(),
    );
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

  it('offers its backup options in a popover that its toolbar opens', async () => {
    const { page } = await pages.open(app);
    const options = page.locator('#backup-options');
    await page.getByRole('button', { name: 'Options' }).click();
    await expect.poll(() => options.isVisible()).toBe(true);
    await page.getByRole('switch', { name: 'Use Cellular Data' }).check();
    expect(await options.isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => options.isVisible()).toBe(false);
  });

  it('reports with the status components, each in its place', async () => {
    const { page, problems } = await pages.open(app);
    await page.waitForFunction(() => customElements.get('copy-button'));
    for (const part of [
      '.notice',
      '.metric meter',
      '.box',
      'figure table',
      'progress[value]',
      'progress:not([value])',
      '.badge',
      '.status-label',
    ]) {
      expect(await page.locator(part).first().isVisible(), part).toBe(true);
    }
    expect(await page.locator('.empty-state copy-button button').isVisible()).toBe(true);
    expect(problems).toEqual([]);
  });

  it('draws its charts and status elements from its data', async () => {
    const { page, problems } = await pages.open(app);
    const drawn = {
      '#usage': '#usage .chart path',
      '#file-sizes': '#file-sizes .chart rect',
      'spark-line': 'spark-line svg',
      '#devices-gauge': '#devices-gauge svg',
      '#backup-activity': '#backup-activity li',
      '#backups-week': '#backups-week td',
    };
    for (const [part, marks] of Object.entries(drawn)) {
      await expect.poll(() => page.locator(marks).count(), { message: part }).toBeGreaterThan(0);
    }
    expect(await page.locator('#backups-week tbody td').count()).toBe(21);
    expect(await page.locator('#backup-activity li').count()).toBe(4);
    expect(problems).toEqual([]);
  });

  it('sets its metrics beside its chart in a wide window, and beneath it on a phone', async () => {
    const { page } = await pages.open(app);
    const boxes = () =>
      page.evaluate(() =>
        ['#usage', '.metrics'].map((part) => {
          const { top, bottom, right, left } = /** @type {Element} */ (
            document.querySelector(part)
          ).getBoundingClientRect();
          return { top, bottom, right, left };
        }),
      );
    await page.setViewportSize({ width: 1280, height: 900 });
    let [chart, metrics] = await boxes();
    expect(metrics.left).toBeGreaterThan(chart.right);
    expect(metrics.top).toBeLessThan(chart.bottom);
    await page.setViewportSize({ width: 390, height: 844 });
    [chart, metrics] = await boxes();
    expect(metrics.top).toBeGreaterThan(chart.bottom);
  });

  it('adds its kinds of file up to the storage its metrics and its chart give', async () => {
    const { page } = await pages.open(app);
    const used = Number(await page.locator('.metric meter').getAttribute('value'));
    const kinds = await page
      .locator('spark-line')
      .evaluateAll((lines) =>
        lines.map((line) => Number(line.getAttribute('values')?.split(' ').at(-1))),
      );
    expect(kinds.reduce((sum, kind) => sum + kind, 0)).toBe(used);
    await page.getByText('Table of storage used').click();
    await expect
      .poll(() => page.locator('#usage table tbody tr').last().textContent())
      .toContain(`${used} GB`);
  });

  it('switches its chart of storage used between a week, a month and a year', async () => {
    const { page } = await pages.open(app);
    const rows = page.locator('#usage table tbody tr');
    await page.getByText('Table of storage used').click();
    await expect.poll(() => rows.count()).toBe(7);
    await page.getByRole('radio', { name: 'Month' }).check();
    await expect.poll(() => rows.count()).toBe(30);
    await page.getByRole('radio', { name: 'Year' }).check();
    await expect.poll(() => rows.count()).toBe(12);
  });

  it('compares its plans in a popover anchored to its button', async () => {
    const { page } = await pages.open(app);
    const button = page.getByRole('button', { name: 'Compare Plans' });
    await button.click();
    const plans = page.locator('#plans');
    await expect.poll(() => plans.isVisible()).toBe(true);
    expect(await plans.getByRole('heading', { name: 'Plans' }).isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => plans.isVisible()).toBe(false);
  });

  it('pauses and resumes its backup from its glass strip', async () => {
    const { page } = await pages.open(app);
    const strip = page.locator('.glass-strip');
    await strip.getByRole('button', { name: 'Pause' }).click();
    expect(await strip.textContent()).toContain('Backup paused');
    await strip.getByRole('button', { name: 'Resume' }).click();
    expect(await strip.textContent()).toContain('Backing up photos');
  });
});

describe('the Photos example', () => {
  const library = 'docs/examples/photos/library/index.html';
  const albums = 'docs/examples/photos/albums/index.html';

  it('has a page in the docs that shows the markup and styles it is made of', () => {
    const read = (/** @type {string} */ path) => readFileSync(path, 'utf8');
    /** Markup without the line breaks and indentation a formatter chooses. */
    const shape = (/** @type {string} */ html) =>
      html.replaceAll(/\s+/g, ' ').replaceAll(/\s*([<>])\s*/g, '$1');
    /** The text a code sample shows, from its place in the page's source. */
    const shown = (/** @type {string} */ id) => {
      const [, code = ''] =
        read('docs/examples/photos.html').match(
          new RegExp(`<code id="${id}"[^>]*>([\\s\\S]*?)</code>`),
        ) ?? [];
      return code.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
    };
    const [, body = ''] =
      read(library).match(/(<nav class="sidebar"[\s\S]*<\/main>)\s*<\/body>/) ?? [];
    const [, pictures = ''] =
      read('docs/examples/photos/albums/coast/pictures.html').match(
        /(<header class="toolbar held">[\s\S]*<\/main>)\s*<\/body>/,
      ) ?? [];

    expect(body).not.toBe('');
    expect(pictures).not.toBe('');
    expect(shape(shown('photos-markup'))).toBe(shape(body));
    expect(shape(shown('photos-pictures'))).toBe(shape(pictures));
    expect(shown('photos-styles').trim()).toBe(read('docs/examples/photos/photos.css').trim());
  });

  it('opens from its page in the docs', async () => {
    const { page } = await pages.open('docs/examples/photos.html');
    await page.getByRole('link', { name: 'Open Photos' }).click();
    await page.waitForURL('**/examples/photos/library/index.html');
  });

  it('moves between its sections by its tab bar, which marks the one a person is in', async () => {
    const { page, problems } = await pages.open(library);
    const current = () => page.locator('.tab-bar [aria-current]').textContent();
    expect((await current())?.trim()).toBe('Library');
    await page.getByRole('link', { name: 'Albums' }).click();
    await page.waitForURL('**/albums/index.html');
    // The address changes first, and the page is set in the document once it has loaded.
    await expect.poll(async () => (await current())?.trim()).toBe('Albums');
    await page.getByRole('link', { name: 'Favorites' }).click();
    await page.waitForURL('**/favorites/index.html');
    await expect.poll(async () => (await current())?.trim()).toBe('Favorites');
    // Favorites has nothing to show, says so, and leads back to the pictures.
    await page.getByRole('link', { name: 'Open Library' }).click();
    await page.waitForURL('**/library/index.html');
    expect(problems.filter((problem) => !problem.includes('Transition was aborted'))).toEqual([]);
  });

  it('turns its tab bar into a sidebar in a wide window, and keeps it from page to page', async () => {
    const { page } = await pages.open(library, { viewport: { width: 1100, height: 800 } });
    const display = (/** @type {string} */ selector) => style(page, selector, 'display');
    expect(await display('.tab-bar')).toBe('flex');
    await page.locator('.tab-bar .sidebar-toggle').click();
    expect(await display('.tab-bar')).toBe('none');
    expect(await display('.sidebar')).toBe('block');
    expect((await page.locator('.sidebar [aria-current]').textContent())?.trim()).toBe('Library');

    // An album is a place of its own in the sidebar, and the sidebar is there on arriving.
    await page.locator('.sidebar').getByRole('link', { name: 'Coast' }).click();
    await page.waitForURL('**/albums/coast/index.html');
    await expect
      .poll(async () => (await page.locator('.sidebar [aria-current]').textContent())?.trim())
      .toBe('Coast');
    expect(await display('.sidebar')).toBe('block');
  });

  it('opens an album beneath Albums, which stays marked, and returns by the back button', async () => {
    const { page } = await pages.open(albums);
    await page.getByRole('link', { name: 'Coast' }).click();
    await page.waitForURL('**/albums/coast/index.html');
    await expect.poll(() => page.locator('.photos a img').count()).toBe(4);
    expect((await page.locator('.tab-bar [aria-current]').textContent())?.trim()).toBe('Albums');
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/albums/index.html');
  });

  /** The name of the picture that fills the view. */
  const inView = (/** @type {import('playwright').Page} */ page) =>
    page.locator('.pages').evaluate((pages) => {
      const view = pages.getBoundingClientRect();
      return [...pages.children].find(
        (child) => Math.abs(child.getBoundingClientRect().left - view.left) < 1,
      )?.id;
    });
  it('opens a picture edge to edge among those of the library, at the one chosen', async () => {
    const { page, problems } = await pages.open(library);
    await page.getByRole('link', { name: 'A sailboat in the harbor at dusk' }).click();
    await page.waitForURL('**/library/pictures.html#harbor');
    await expect.poll(() => page.locator('.tab-bar').count()).toBe(0);
    await expect.poll(() => inView(page)).toBe('harbor');
    expect(await page.locator('.pages > .picture').count()).toBe(12);
    // The pictures are swiped through, with no dots to count them by.
    expect(await page.locator('.page-control').count()).toBe(0);

    // The picture reaches the top and both sides of the window, whole, and the
    // toolbar floats over it.
    const picture = await page.locator('#harbor img').boundingBox();
    const window = page.viewportSize();
    expect(picture).toMatchObject({ x: 0, y: 0, width: window?.width });
    expect(picture?.height).toBeLessThanOrEqual(window?.height ?? 0);
    const back = await page.locator('.toolbar .back').boundingBox();
    expect((back?.y ?? 0) + (back?.height ?? 0)).toBeLessThan(picture?.height ?? 0);
    // Over a picture the toolbar is glass from the start, and its title is plain.
    const glass = await page.evaluate(() => {
      const bar = getComputedStyle(
        /** @type {Element} */ (document.querySelector('.toolbar')),
        '::before',
      );
      return { opacity: bar.opacity, blur: bar.backdropFilter };
    });
    expect(glass.opacity).toBe('1');
    expect(glass.blur).toContain('blur');
    expect(await style(page, '.toolbar .title', 'background-color')).toBe('rgba(0, 0, 0, 0)');

    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/library/index.html');
    expect(problems.filter((problem) => !problem.includes('Transition was aborted'))).toEqual([]);
  });

  it('moves to the next picture and back as the pictures are scrolled to either side', async () => {
    const { page } = await pages.open('docs/examples/photos/library/pictures.html');
    await expect.poll(() => inView(page)).toBe('dunes');
    const width = page.viewportSize()?.width ?? 0;
    const scroll = (/** @type {number} */ left) =>
      page.locator('.pages').evaluate((pages, left) => pages.scrollTo({ left }), left);
    // Most of the way to the next picture settles on it; a little way back returns.
    await scroll(width * 0.7);
    await expect.poll(() => inView(page)).toBe('shore');
    await scroll(width * 0.4);
    await expect.poll(() => inView(page)).toBe('dunes');
    // The arrow keys move a picture at a time.
    await page.locator('.pages').focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => inView(page)).toBe('shore');
  });

  it('opens a picture from an album among those of the album, and returns to it', async () => {
    const { page } = await pages.open('docs/examples/photos/albums/coast/index.html');
    await page.getByRole('link', { name: 'The tide coming in' }).click();
    await page.waitForURL('**/albums/coast/pictures.html#tide');
    await expect.poll(() => inView(page)).toBe('tide');
    expect(await page.locator('.pages > .picture').count()).toBe(4);
    const back = page.locator('.toolbar .back');
    await expect.poll(() => back.textContent()).toBe('Coast');
    await back.click();
    await page.waitForURL('**/albums/coast/index.html');
  });

  it('keeps its pages in one navigation stack, and sets a page down as it was left', async () => {
    const { page, problems } = await pages.open(library, {
      ...phone,
      viewport: { width: 390, height: 400 },
    });
    await page.evaluate(() => Object.assign(window, { marked: true }));
    const marked = () => page.evaluate(() => 'marked' in window);
    const title = () => page.locator('main h1, .toolbar .title').first().textContent();

    // Down the library to a picture, into it, and back to where the library was.
    await page.evaluate(() => scrollTo({ top: 150, behavior: 'instant' }));
    await page.evaluate(() => void navigation.navigate('pictures.html#market'));
    await page.waitForURL('**/library/pictures.html#market');
    await expect.poll(() => inView(page)).toBe('market');
    await page.locator('.toolbar .back').click();
    await page.waitForURL('**/library/index.html');
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(150);

    // Across to another section and into an album, two folders down.
    await page.getByRole('link', { name: 'Albums' }).click();
    await page.waitForURL('**/albums/index.html');
    await expect.poll(title).toBe('Albums');
    expect(await page.title()).toBe('Albums · Photos · Mothership');
    await page.getByRole('link', { name: 'Coast' }).click();
    await page.waitForURL('**/albums/coast/index.html');
    await expect.poll(title).toBe('Coast');
    await page.getByRole('link', { name: 'Library' }).click();
    await page.waitForURL('**/library/index.html');
    expect(await marked()).toBe(true);

    // The way out of the example is out of the stack.
    await page.getByRole('link', { name: 'Examples' }).click();
    await page.waitForURL('**/docs/examples/index.html');
    expect(await marked()).toBe(false);
    expect(problems.filter((problem) => !problem.includes('Transition was aborted'))).toEqual([]);
  });

  it('shows every picture, each square and described', async () => {
    const { page, problems } = await pages.open(library);
    const pictures = await page.locator('.photos img').evaluateAll((images) =>
      images.map((image) => {
        const picture = /** @type {HTMLImageElement} */ (image);
        const box = picture.getBoundingClientRect();
        return {
          loaded: picture.complete && picture.naturalWidth > 0,
          square: Math.abs(box.width - box.height) < 1,
          described: picture.alt.length > 0,
          top: Math.round(box.top),
        };
      }),
    );
    expect(pictures).toHaveLength(12);
    for (const picture of pictures) {
      expect(picture).toMatchObject({ loaded: true, square: true, described: true });
    }
    // The pictures of a row stand at one height.
    expect(pictures[0].top).toBe(pictures[1].top);
    expect(problems).toEqual([]);
  });

  it('leads back to the examples from each section', async () => {
    const { page } = await pages.open(library);
    await page.getByRole('link', { name: 'Examples' }).click();
    await page.waitForURL('**/docs/examples/index.html');
  });

  it('can be installed as an app that opens at its Library', async () => {
    const { page } = await pages.open(albums);
    const url = await page
      .locator('link[rel="manifest"]')
      .evaluate((link) => /** @type {HTMLLinkElement} */ (link).href);
    const response = await page.request.get(url);
    const manifest = await response.json();
    expect(response.headers()['content-type']).toBe('application/manifest+json');
    expect(manifest.display).toBe('standalone');
    expect(new URL(manifest.start_url, url).pathname).toMatch(
      /\/examples\/photos\/library\/index\.html$/,
    );
    expect(page.url().startsWith(new URL(manifest.scope, url).href)).toBe(true);
    for (const icon of manifest.icons) {
      expect((await page.request.get(new URL(icon.src, url).href)).status(), icon.src).toBe(200);
    }
  });
});

describe.each([
  ['Account', 'docs/examples/account/index.html', 'account/sign-in.html'],
  ['Photos', 'docs/examples/photos/library/index.html', 'photos/library/index.html'],
  ['Reminders', 'docs/examples/reminders/index.html', 'reminders/index.html'],
  ['Settings', 'docs/examples/settings/index.html', 'settings/index.html'],
  ['Storage', 'docs/examples/storage/index.html', 'storage/index.html'],
])('the %s example, installed', (name, path, start) => {
  it('asks on every page to be resized for the on-screen keyboard', () => {
    const folder = `docs/examples/${name.toLowerCase()}`;
    const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) =>
      file.endsWith('.html'),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const [, viewport = ''] =
        readFileSync(`${folder}/${file}`, 'utf8').match(
          /<meta\s+name="viewport"\s+content="([^"]*)"/,
        ) ?? [];
      expect(viewport.split(/,\s*/), file).toContain('interactive-widget=resizes-content');
    }
  });

  it('opens standing alone at its first page, under its own name', async () => {
    const { page } = await pages.open(path);
    const url = await page
      .locator('link[rel="manifest"]')
      .evaluate((link) => /** @type {HTMLLinkElement} */ (link).href);
    const manifest = await (await page.request.get(url)).json();
    expect(manifest).toMatchObject({ name, short_name: name, display: 'standalone' });
    expect(new URL(manifest.start_url, url).pathname.endsWith(`/examples/${start}`)).toBe(true);
    expect(page.url().startsWith(new URL(manifest.scope, url).href)).toBe(true);
  });

  it('wears an icon of its own, as a vector and at the sizes a home screen takes', async () => {
    const { page } = await pages.open(path);
    const links = await page.evaluate(() => ({
      manifest: /** @type {HTMLLinkElement} */ (document.querySelector('link[rel="manifest"]'))
        .href,
      touch: /** @type {HTMLLinkElement} */ (document.querySelector('link[rel="apple-touch-icon"]'))
        .href,
      tab: /** @type {HTMLLinkElement} */ (document.querySelector('link[rel="icon"]')).href,
    }));
    const manifest = await (await page.request.get(links.manifest)).json();
    const icons = manifest.icons.map(
      (/** @type {{ src: string }} */ icon) => new URL(icon.src, links.manifest).href,
    );
    // The page and the manifest name the same icon, and it is the example's own.
    expect(icons).toContain(links.touch);
    expect(icons).toContain(links.tab);
    for (const icon of icons) {
      expect(icon).toContain(`/examples/${name.toLowerCase()}/icon`);
      expect((await page.request.get(icon)).status(), icon).toBe(200);
    }
    expect(manifest.icons.map((/** @type {{ sizes: string }} */ icon) => icon.sizes)).toEqual([
      'any',
      '180x180',
      '512x512',
    ]);
    // Every example's icon carries the Mothership mark on its corner of ink.
    const drawing = await (await page.request.get(links.tab)).text();
    expect(drawing).toContain('fill="#1d1d1f"');
    expect(drawing).toContain(`<title>${name}</title>`);
  });
});
