# Conventions

The principles and rules every change to Mothership follows. [README.md](README.md)
says what Mothership is; [PLAN.md](PLAN.md) says what remains to be built.

## Principles

1. **Guided by Apple, ruled by the web.** Apple's Human Interface Guidelines (HIG)
   guide vocabulary, structure and behavior, and Apple's own web practice is equal
   evidence. Where they differ, the web's needs decide.
2. **HTML first.** Native elements do the work and are styled by default, with no
   classes. Variants are opt-in classes and inherited custom properties. Script
   exists only where the platform has no primitive, enhances server-rendered light
   DOM, and every pattern works in reduced form without it.
3. **Safari first, on current engines.** Mothership is built for the current
   release of Safari, Chrome and Firefox, and nothing older. Anything all three
   ship is used outright. Anything Safari ships is used, provided the engines
   without it degrade gracefully. Each fallback is isolated, named for the
   feature it covers, and deleted with the release that brings that feature to
   the last of the three.
4. **The environment is inheritance.** Inherited custom properties act as SwiftUI
   environment values: an accent recolors a subtree, a control size resizes the
   controls inside it, and an appearance can be forced on it.
5. **Touch first, pointer and keyboard equal.** Nothing depends on hover.
6. **Adaptive by default.** Dynamic Type, light and dark, increased contrast, forced
   colors, reduced motion and transparency, right-to-left, safe areas and standalone
   display are part of every component. Layout follows available size; pointer type
   affects only hit targets.
7. **The site always wins.** All library CSS sits in one `mothership` cascade layer
   at flat specificity, with no `!important`, so a site's own CSS overrides it.
   Names carry no brand prefix: descriptive custom elements, bare classes, bare
   tokens.
8. **Light and CSP-safe.** No inline styles or scripts, no asset URLs in library
   CSS, no user-visible strings, and script writes styles only through CSSOM.
   Glyphs are SVG files a page places in its own markup, never drawn in from CSS.
9. **Honest imitation.** Native where the platform provides it (controls, pickers,
   haptics, scrolling), restrained elsewhere; never a look that promises behavior
   the web cannot deliver.

## Sources

Every value and rule has a named source, never credited to a source that does not
state it.

| Source                    | Supplies                                                                                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HIG                       | Component vocabulary, roles and behavior rules; the layering of controls above content; capitalization; the system colors and grays in light, dark and increased contrast; the text-style and Dynamic Type tables; hit-target sizes and spacing; right-to-left mirroring |
| Apple's web CSS, measured | What the HIG does not state: label, fill, background and separator values; the 17px root; the blur behind glass; pill buttons; focus rings; popover and item radii; web curves and durations; global and local navigation                                                |
| Apple's native frameworks | Spring presets, by their published duration and bounce; how a refresh control is pulled, refreshes and settles, measured                                                                                                                                                 |
| WCAG 2.2 AA               | The contrast gate for text. Non-text 3:1 is guaranteed under increased contrast; at default contrast, control surfaces follow Apple's values                                                                                                                             |
| The web platform          | Everything else: native elements, URLs, the back button, selection, zoom                                                                                                                                                                                                 |

Where sources differ, the web platform and accessibility come first, then Apple's web
practice, then the HIG. Choices inferred rather than stated, such as inline feedback
in place of toasts, are labelled as Mothership's own. Two values fit what Apple does
not publish, and are recorded as fits, not as Apple's: the curve and duration a sheet
moves with, which approximate the system's sheet spring, and the dimming behind a
sheet.

Guidance is read, not remembered: build or change a component against the current
text of its HIG page (`https://developer.apple.com/design/human-interface-guidelines/<page>.md`),
and name the source of a measured value in the commit that introduces it. Link and
paraphrase the HIG; never reproduce it, and never commit Apple's fonts, symbols,
artwork or code.

## Structure

- **Names.** Lowercase kebab-case for every file and folder, except the
  conventional uppercase root documents and names a tool requires. Source files
  are `.js`, `.css` and `.html`.
- **One thing per file, named for it.** A module exports the one class or function
  its file name describes; a stylesheet is named for its category. A module of
  the charts that is not an element holds one concern, named for it, and exports
  the functions and types that concern is made of.
- **Self-contained files.** A stylesheet wraps itself in its layer and a module
  stands alone. Only the library's entry files import, and the charts: `charts/`
  holds the chart elements and the pure modules they are built on, which import
  one another and nothing outside the folder.
- **One home per component.** A component's rules are one contiguous, named section
  of one stylesheet.
- **`:has()` is asked of what it styles.** A rule that asks what an element holds
  styles that element, or, for a toolbar and a sidebar, a part or a sibling of it.
  The root and the body are asked only for their own styles: a rule that styled
  something inside them by what they hold would have the browser match much of
  the page again each time anything is put into it.
- **Siblings share a name.** An element or behavior has a test, a fixture and a docs
  section of the same name.
- **No catch-alls.** No `utils`, `helpers`, `shared` or `misc`, and no barrel files
  besides the script entry.
- **Elements and behaviors.** An element is a light-DOM class with a static
  `define()`, and registration skips a name that is taken. A behavior is a function
  that listens on the document or the window, so it enhances native elements and
  goes on working when the page's content is replaced. Neither uses Shadow DOM or
  `innerHTML`, and neither needs markup injected for it. Children are found when an
  event arrives, state is styled through ARIA, native pseudo-classes and custom
  states, a custom event never takes a native event's name, and upgrading moves
  nothing on the page. An element that draws what a page gives it as data, such
  as a ring gauge, a timeline or a chart, makes the parts it draws inside itself,
  and a page sets that data through its properties.
- **Glyphs.** `glyphs/<name>.svg` holds one of Mothership's own glyphs, drawn for
  it and never traced from another set, and named for its shape, such as
  `check-circle`. Each draws on a 20-point square as a `<symbol id="glyph">` with
  no fill, stroke or style of its own, so a page's
  `<svg class="icon"><use href="…/glyphs/<name>.svg#glyph"/></svg>` takes the
  color and size of the text beside it, and the file also draws the glyph where it
  is opened as an image. A glyph is added when a component or an example needs it.
- **Shallow.** Folders of shipped files hold files only.
- **The docs are a site built with the library.** `docs/index.html` is the overview,
  `docs/get-started.html` the way in, and `docs/foundations/` and `docs/components/`
  hold one page per topic, grouped and named as the Human Interface Guidelines group
  them. It is a site to read, not an app: each page opens with the site header, and
  it links the stylesheet and, through `docs/site.js`, only the behaviors and elements it uses, so
  its pages dissolve into one another. `docs/docs.css`, `docs/docs.js`, `docs/highlight.js`, which colors the code samples, and `docs/samples.js`, which gives the samples of elements that draw data their data and the sample refresh control the work it waits on, are the
  site's own and sit outside the library's layers. The site shows one list of
  reminders throughout: the same reminders, in the same states, with the same words,
  in the overview's first scene and in the Reminders example, whose own styles and
  JavaScript the overview's playground runs. The scenes that open the overview's
  points are made of the library's own components, are inert, and move only with the
  page's scrolling, holding still under reduced motion. `docs/examples/index.html`
  lists the examples, and each has a page of its own beside it,
  `docs/examples/<name>.html`, that runs it or opens it and shows the markup, styles and JavaScript it is made of. An example
  that is an app of its own lives in `docs/examples/<name>/`: it links the whole
  library and opens with a toolbar, and its first page leads back to the list.
  `404.html`, at the root, is the site's page for an address that leads nowhere; it
  is shown at any address, so it reaches every file by a path from the root.
- **Nothing generated is committed**, except brand artwork rendered once from its
  SVG source where a platform takes no SVG. Tests never sit among shipped files; a
  script's test sits beside it.

## Checks

Vite+ is the development toolchain and `vp` is its command, run as `npx vp` where it
is not installed globally. It never touches what ships.

- **`vp check`** formats with Oxfmt, lints with Oxlint on the repository's own
  rule set in `vite.config.js`, modelled on Cloudflare's shared Oxlint rules and
  needing no package of rules, and type-checks every JavaScript file against its
  JSDoc, strictly, as `jsconfig.json` asks. The files stay JavaScript; the types
  are in their comments. `vp check --fix` applies the formatting and the safe
  fixes.
- **`vp test`** runs the tests with Vitest, and `vp test tests/pages/<name>.test.js`
  runs one file of them. While a change is being made, and before it is committed,
  run the files it affects: the test named for each component, fixture or script it
  touches, and the docs tests where it touches the site. Run the whole suite on each
  commit once, when the branch is made ready, and not after each edit. `vp run tests`
  is the whole suite as a task that remembers a passing result: it runs again only
  when a file the tests read, or a page they load reads, has changed, and says which
  file that was. CI runs `vp test`, which remembers nothing. Vitest cannot
  find the affected files itself, since a page test loads its styles in a browser
  and does not import them. `vp test --watch tests/pages/<name>.test.js` runs a file
  again whenever a stylesheet, a behavior, an element, a chart, a fixture or a docs page
  changes. A script's tests sit beside it. Module tests, in `tests/modules`, run the
  charts' pure modules under Node, with no page: the scales and their ticks, for
  numbers and for time in a zone, the paths and the markers, gaps, extents, limits,
  bins and quantiles, bands, the nearest position, the crosshair's keys,
  downsampling, where the labels go, a view a person moves and the scroller that stands for it, and the table and the CSV. Page tests, in `tests/pages`, drive Chromium against `scripts/serve.js`, which serves
  the repository's files exactly as they are on disk under a strict content security
  policy, so a test loads what a consumer would ship, and fails on any console error
  or policy violation. They cover the stylesheet's own rules (every rule in a
  `mothership` layer, no `!important`, no id selectors, no asset URLs, and no
  `background` shorthand holding a custom property, which reads back from the
  CSSOM as empty longhands and hides the token from a page's own checks), how little of a page is matched against the stylesheet again when something is put into it, the tokens,
  the document base, the utilities, the skip link, the icon, layout, the list, the box, the
  dashboard, the disclosure control, the table, the button, the text field, the toggle, the segmented
  control, the search field, the slider, the pop-up button, the color well, the
  picker, the progress indicator, the gauge, the badge, the status label, the metrics, the notice, the empty state,
  the copy button, the refresh control, the anchored popover, the segment gauge, the interval grid, the glass strip, the timeline list, the charts, the toolbar, the tab bar, the sidebar, the site header, the local bar, the navigation stack, the sheet, the popover, the action sheet, the menu, the alert, the tip, the tooltip, pages and the page control, the transitions between
  pages, the toolbar they hold, the back button, scrolling within a page and the docs. A test of styles also
  checks that its fixture fits from 320 to 1280 points wide and at the largest text
  sizes. Where a component draws something a person's own colors would lose, its test
  holds it under forced colors. Every docs page found on disk is checked: it loads cleanly,
  fits from 320 to 1680 points wide and at the largest text size, links only to pages
  that exist, marks one place in the site's navigation as current, and passes axe, the accessibility checker, in the light and the dark appearance, each with and without increased contrast. Every fixture passes it the same four ways, as a piece of a page: without the rules about a whole one, its landmarks, first heading and skip link. A code sample is seen to be colored by its language, left as written, and legible in both appearances. In a wide
  window a page's contents sit beside its column and the overview's playground beside
  its options. The overview's three points each open with an inert scene, and each
  scene follows the page's scrolling and holds still under reduced motion. The
  overview's header waits until its logotype has scrolled away, and a link to a place
  on a docs page travels there. The page for an address that leads nowhere is checked
  the same way at an address no file has, where it answers with a 404 status. The
  overview's playground runs the Reminders example's own styles and JavaScript. The
  Reminders example is walked through: into a list and back by its back button, a
  list refreshed by a pull and from its More menu, a reminder added from its sheet, a named one kept until an action sheet is answered, its reminders searched, completed from its More menu and cleared once an alert is answered, its toolbar's buttons explained by their tooltips, and out to the list of examples; its manifest is held to the example it installs, and the color its pages give the window's frame to their background; its page in the
  docs is held to the markup, styles and JavaScript it shows. The Settings example
  is held to its page in the same way, and each of its settings is changed and seen
  to take effect. The Storage example is held to its page too, and is seen to show
  each of the status components, to set its metrics beside its chart or beneath it by the width there is, and to open its popover of options. The Account example is held to its page as well: it is signed in to and out of, refused with an error beneath the password, and an account is created and deleted once an alert is answered. The Photos example is held to its page as well: its
  sections are moved between by its tab bar, which a wide window turns into its sidebar, an album is opened and left, a picture is opened among those of the library or its album, at the
  one chosen, and the next is scrolled to, its pages are seen to be one navigation stack, which sets the library down again where it was scrolled to, each picture is seen to load, and its manifest is held to the app it installs. Each example is
  held to a manifest and an icon of its own, the same on its pages as in its manifest. A page test loads the
  fixture of its own name in `tests/fixtures`, or a docs page by its path. A fixture of an element that draws data gives it that data from a module of the same name beside it, since the policy refuses a script written in the page.
- **`node scripts/serve.js`** serves the repository the same way, for looking at
  a page by hand. An address with no file gets `404.html` and a 404 status, as the
  deployed site answers it.
- **`node scripts/print-springs.js`** prints the spring tokens the SwiftUI presets
  derive; a test holds `styles/tokens.css` to them.
- **`node scripts/print-release-notes.js`** prints the notes of the release at
  `HEAD`, or at a revision given to it.
- **`node scripts/print-digests.js`** prints the SHA-256 digest of every file the
  package ships, as `sha256sum` writes them; a test holds the list to what the
  package holds.
- **`vp hooks enable`** turns on the commit hooks, once per clone. The pre-commit
  hook runs `vp check --fix` on the staged files, and the commit-msg hook checks
  the message against the commit conventions.
- **`node scripts/check-commits.js <range>`** checks finished history, such as
  `origin/main..HEAD`: every message, and that no fixup or merge remains.
- **CI** runs `vp check` and `vp test` on every push to a pull request and to
  `main`, and the history check once a pull request is ready for review. A draft
  may carry fixups. The browser is kept between runs, and a push that changes only
  the documents at the repository's root skips the tests, since none reads them.
- **Dependencies** install with lifecycle scripts disabled. They are the toolchain,
  the browser driver, axe-core and Node's type declarations, which the type check
  reads for the scripts and tests, and none of them ships.

## Deployment

The docs site is a Cloudflare Worker named `mothership` that holds static assets
only, with no Worker script, and is served at <https://mothership.style/>.
Cloudflare's own builds watch the repository and run `npx cf@1.0.0-rc.3 deploy .`
on every push to `main`, which publishes the repository as the asset directory.
The version is pinned in the build's settings on Cloudflare. There is no build
step, no deploy workflow and no secret in the repository, and the Cloudflare CLI
is not a dependency.

- **`cloudflare.config.ts`** names the Worker and its address. Files are served by
  the paths they have on disk, as `scripts/serve.js` serves them, and an address
  with no file is answered by `404.html` with a 404 status. It exports a plain
  object and imports nothing, so it loads without the Cloudflare CLI installed.
- **`.assetsignore`** leaves everything out, then names what is published: the two
  entry files, `styles/`, `elements/`, `charts/`, `behaviors/`, `glyphs/`,
  `brand/`, `docs/` and `404.html`. A new shipped folder is added there.
- **`_headers`** carries the content security policy of `scripts/serve.js` to every
  response, with one allowance for Cloudflare Web Analytics: its script, whose
  report goes to the site's own address. Cloudflare adds that script to each
  page as it is served; no file in the repository names it. The test of
  `scripts/serve.js` holds the rest of the policy equal.
- **`_redirects`** sends the root to `docs/index.html`, so every page keeps the
  relative paths it has in the repository.

## Documentation

- **State present fact.** Documentation and comments describe the repository as it
  is at their own commit. Write "Sheets dismiss by swipe", never "Sheets now
  dismiss by swipe". There are no decision records, changelog or history narration;
  the commit log is that record.
- **Keep every commit true.** A commit that changes behavior, structure or a name
  updates every document and comment that describes it.
- **Keep the plan true.** `PLAN.md` states the intended work as of its own commit:
  what remains to build, in what order, and the open questions. A commit that
  builds, changes, adds or drops planned work edits the plan in the same commit.
  Finished work leaves the plan and is described here, in the readme or in the
  docs. The plan has no fixed end; new work joins it when it is taken up.
- **One word for one thing.** The docs site says "toolbar", never "bar"; "a
  person" and "people", never "reader" or "user"; "Human Interface Guidelines" in
  full wherever the text refers to them; and "JavaScript", never "script", so a pattern
  works "without JavaScript".
- **The site describes the library, not where it looked.** The docs site names
  the Human Interface Guidelines as its guide and credits no value to Apple's
  websites or frameworks. A value's source is recorded in the commit that
  introduces it.
- **A docs page is shaped as its neighbors are.** A page with three or more
  sections lists them under "On this page", in the order they appear. A component
  page sets its sections in the order of the alphabet. A page's description says
  what its opening paragraph says, and names every subject the page covers. A
  component's section ends by naming the Human Interface Guidelines page that
  guided it, where there is one. Every example page's title ends with the site's
  name.
- **One thing is written one way.** Markup that appears in more than one place is
  the same in each: a sample in the docs, the example that uses it and the fixture
  that tests it. A switch, for one, carries both the `switch` attribute and
  `role="switch"` wherever it is written.
- **What a change adds, the pages that describe it gain.** A commit that adds a
  component adds it to the readme's account of what the library holds and to the
  list of what the tests cover, here. A commit that gives an example a component
  says so in the opening paragraph of that example's page in the docs. A commit
  that adds or removes a file the project structure names changes the structure in
  `PLAN.md`.
- **Read across before a branch is ready.** Before a pull request is marked ready,
  read the pages the branch touched beside their neighbors, and the readme and the
  plan against what the branch changed, for anything that has drifted from these
  rules.
- **This file is the only agent entry point.** There is no `CLAUDE.md`. It
  describes only checks and structure that exist.

## Commits

- **Conventional Commits, imperative mood:** `type(scope): lowercase summary`, with
  no trailing period. The subject completes "this commit will ___".
- **Types:** `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `chore`.
- **Scopes name something that exists:** `tokens`, `base`, `utilities`, `site`,
  `ci`, `repo`, or a component, element or behavior. Omit the scope when a change
  spans the project.
- **One commit, one concern.** Fold corrections into the commit they correct. The
  test is whether one honest subject covers the whole without becoming a list.
- **Bodies explain the change:** the problem, the resulting behavior, and why this
  approach fits, in connected prose scaled to the change. No file inventories and
  no account of abandoned attempts.
- **`!` marks a breaking change** (`feat(tokens)!:`), with a `BREAKING CHANGE:`
  footer naming what a consumer loses.
- **Authorship:** the maintainer is author and committer. An AI contributor is
  credited with a `Co-Authored-By:` trailer and never as author. That trailer is
  the whole of the credit: a commit carries no link to the session it was written
  in, and the commit check refuses one.

## Versions

Versions follow from the commit log. Below 1.0.0, a breaking change bumps the minor
and `feat`, `fix` and `perf` bump the patch. From 1.0.0, a breaking change bumps
the major, `feat` the minor, and `fix` and `perf` the patch.

A change is breaking when a documented name (token, class, element, attribute,
event, layer or export) is removed or renamed, required markup changes, the root
font size changes, or a fallback is deleted, which ends support for the engine
releases it served. Refining a value is not breaking.

`node scripts/next-version.js` prints the version the commits since the last
`v<version>` tag call for. Before any release it prints 0.1.0.

## Releases

A release is made by running the Release workflow by hand, on `main`, with the
version to release. It publishes the package, makes the tag and the release, and
does nothing else. Nobody pushes a tag: the workflow makes it, on the commit it
checked and published.

- **The version is given to the run, and checked.** It must be the one
  `node scripts/next-version.js` prints, the version the commits since the last
  release call for. `package.json` stays at `0.0.0`; the workflow writes the
  version into the package as it publishes, so no commit is made for a release.
- **The package** is `@jsmecham/mothership` on GitHub Packages, the registry
  `package.json` names. It holds the two entry files and `styles/`, `elements/`,
  `charts/`, `behaviors/` and `glyphs/`. Installing it takes a GitHub token, as that registry asks of
  every package.
- **The release** on GitHub carries the digests `scripts/print-digests.js` prints,
  as a file `sha256sum --check` reads, so a copy of the shipped files can be
  checked without npm.
- **The notes** of a release are read from its commits, as its version is, and
  are not written by hand: `node scripts/print-release-notes.js` prints what the
  commits since the release before break, add and fix, each on a line under the
  part of the library it changes. A breaking change is followed by the text of
  its `BREAKING CHANGE:` footer, so the footer is written for the person who
  must change their page. Commits a consumer does not see are left out. The first version lists every commit since the first, and has no breaking changes, since nothing came before it to break. There
  is no changelog file; the releases are that record.
- **The workflow** refuses, before it makes anything, a run that is not on `main`,
  a version that is not one, one already tagged, and one other than the commits
  call for. A run that failed after publishing the package can be run again: a
  version already in the registry is left there. It uses the token the run is
  given and no secret of the repository's.

## Pull requests

- **Titles** are imperative and sentence case, describing the whole outcome.
- **Bodies** follow the template: an opening paragraph giving the problem and the
  resulting behavior in the present tense, then `## Validation` and
  `## Compatibility`. No footer.
- **History.** Push work as it is made. Before a pull request is marked ready,
  rewrite its branch into the logical commits it should leave on `main`. Read
  across the docs for drift, as Documentation asks, at the same time.
- **Merging** is by rebase, so `main` keeps those commits.

## Delegated work

- **Fit the model to the task.** An agent that starts another session or a
  subagent chooses the model and effort the delegated task needs: the most capable
  model at high effort for design decisions, accessibility and contrast work, and
  changes across several files; a lighter model at lower effort for contained,
  mechanical work, such as running checks, reading CI or a small docs edit.
