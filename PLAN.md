# Mothership implementation plan

This plan is what we intend to build to start. It evolves with the work: a commit
that builds, changes, adds or drops planned work updates the plan in the same
commit, so it always describes what remains from that commit forward. Finished work
leaves the plan and is described by the docs.

[README.md](README.md) says what Mothership is and what it targets.
[AGENTS.md](AGENTS.md) holds the principles, sources and conventions the plan
builds on.

## Project structure

```
mothership.css          entry: the layer order, then one import per stylesheet
mothership.js           entry: registers every element, installs every behavior
styles/
  tokens.css  base.css  layout.css  controls.css  navigation.css
  presentation.css  status.css  transitions.css  utilities.css
elements/
  pull-down-button.js  copy-button.js
behaviors/
  sheet.js  navigation.js

docs/
  index.html  foundations.html  components.html
  examples/<name>/
tests/
  <name>.test.js          component tests, run in the browser
  pages/<name>.test.js    page tests, run against the plain static server
  fixtures/<name>.html
  support/
scripts/
  <verb-noun>.js  <verb-noun>.test.js
```

The two entry files and `styles/`, `elements/` and `behaviors/` are everything a
browser loads and everything the package publishes.

## Design

Of the foundations, the layers, tokens, spacing, glass and materials, motion and the
environment are built. What follows is the design of what remains.

### Dynamic Type

- The root is `106.25%`: 17px at the default browser size, following the browser's
  font-size setting. On iOS and iPadOS it takes the system body text style, so the
  system Dynamic Type setting drives it. Other engines use the standard text-scale
  opt-in where they support it.
- Text styles start from the HIG's default table (34, 28, 22, 20, 17, 17, 16, 15,
  13, 12, 11) and are fitted to its Dynamic Type table: titles grow more slowly
  than body text, captions never drop below 11px, and sizes stop at the HIG's
  largest.
- Spacing and control heights grow more slowly than text, as native controls do.
- Text in fields never renders below 16px, so iOS does not zoom on focus.
- The root size is the library's one global side effect; a site overrides it in
  one line.

### Foundations still to come

- The HIG's increased-contrast variants for every system color; only green has
  one.
- Forced colors mapped to system color keywords throughout.
- Continuous corners where an engine supports them.

### Touch and sheets

- **Targets.** 44px wherever any pointer is coarse and 28px otherwise, extended
  invisibly where the visual is smaller, with the HIG's spacing between targets.
- **Response.** Pressed feedback starts on pointer down, and hover styles apply
  only where hover exists.
- **Sheet gesture.** A sheet dismisses by swipe, tracking the finger and finishing
  with the system spring. A sheet with unsaved changes confirms through an action
  sheet first.
- **On-screen keyboard.** A sheet keeps its focused field and its actions above the
  keyboard.
- **Scroll lock.** A modal presentation locks the page behind it, including when
  the sheet is too short to scroll.
- **Native controls** stay native, so the platform supplies its pickers, keyboards
  and haptics. Fields leave room for what password managers and autofill inject.
- **Viewport.** Layouts honor safe-area insets and use dynamic viewport units.
  Pinch zoom is never disabled.

### Navigation

Navigation is a set of patterns chosen by context.

| Pattern               | Use                                                                        | Source               |
| --------------------- | -------------------------------------------------------------------------- | -------------------- |
| Tab bar               | Up to five top-level sections; bottom edge when compact, top when regular  | HIG                  |
| Sidebar               | Many destinations or two levels of hierarchy; hideable, shown when regular | HIG                  |
| Tab bar and sidebar   | One landmark that offers both, with a control to switch                    | HIG                  |
| Toolbar               | A title, one primary action on the trailing side, at most three groups     | HIG                  |
| Global and local bars | A site bar that scrolls away and a pinned local bar with underline tabs    | Apple's web practice |

A tab bar takes the bottom edge in an installed app. In a browser tab it sits at
the top, clear of mobile Safari's own toolbar.

### Installed web apps

- In standalone display the layout owns the screen: bars extend under the status
  bar and home indicator, the tab bar takes the bottom edge, and on desktop the
  toolbar is the draggable title bar.
- The documented page head covers the manifest, icons, theme color per appearance
  and the status bar style. The examples are installable.
- No service worker is required or shipped; the docs give a recipe for offline
  start.

### View transitions

- **Across pages.** Cross-document transitions ship in the library. Push and pop
  slide in the reading direction, section switches cross-dissolve, sheets rise from
  the bottom edge, and bars hold still. The navigation behavior sets the direction;
  without script every navigation is a dissolve.
- **Within a page.** List changes, disclosure and appearance switches animate where
  it helps continuity.
- The browser's own back-swipe transition is left alone, reduced motion turns
  movement into a dissolve, a page opts out with one declaration, and engines
  without cross-document transitions simply navigate.

### Script

- **Elements** (`<pull-down-button>`, `<copy-button>`) are light-DOM classes with a
  static `define()`. Registration skips a name that is taken.
- **Behaviors** (sheets, navigation transitions) are document-delegated functions
  that enhance native elements and survive DOM replacement.
- Both follow the same rules: no Shadow DOM, no `innerHTML`, no required injected
  DOM; children are queried at event time; state is styled through ARIA, native
  pseudo-classes and custom states; custom events never reuse native names;
  upgrading causes no layout shift.

### Distribution

- The library has no build: no bundler, transpiler or generated output. Because
  every shipped file is self-contained, a consumer can link the two entry files as
  they are, link files individually with their own content hashes and integrity,
  or concatenate them in the documented order into one file to hash, inline or
  serve.
- ESM only. Subpath exports are the whole public surface; subpath imports serve the
  repository's own scripts and tests. The docs include an optional import-map
  snippet.
- npm, with a committed lockfile and no dependencies.
- A release publishes the SHA-256 digest of every shipped file, so a pinned copy
  can be vendored and verified without a Node toolchain.

## What we build to start

| Area         | Components                                                                                                                                                                                                                                                             |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Controls     | Buttons (plain, bordered, tinted, prominent; primary, cancel and destructive roles; toggle-style), text fields with hint and error, text views, search fields, pop-up buttons, toggles (switch, checkbox, radio), segmented controls, sliders, pickers and color wells |
| Layout       | Page container, stack, row, grid; lists (grouped, plain), boxes, tables, disclosure controls                                                                                                                                                                           |
| Navigation   | The patterns above                                                                                                                                                                                                                                                     |
| Presentation | Sheets, alerts, action sheets, popovers (a sheet when compact), menus, pull-down buttons                                                                                                                                                                               |
| Status       | Progress and activity indicators, gauges, notices, badges, empty states, copy button                                                                                                                                                                                   |
| Icons        | A sizing and alignment contract for any SVG set; the few glyphs components need are drawn in CSS                                                                                                                                                                       |
| Examples     | Generic apps that exercise everything: settings, list and detail, sign-in, a simple dashboard                                                                                                                                                                          |
| Docs         | Get started and the page head; foundations; a component reference with one section each                                                                                                                                                                                |

A component is complete when it has every applicable state (rest, hover, pressed,
focus, selected, disabled, invalid, busy), every adaptation the adaptive-by-default
principle names, a working form without script, tests for
the checkable guidance, and a place in an example.

Candidates for later, added to the plan when we take them up: tab views, tooltips
and tips, combo boxes, token fields, steppers, context menus, sheet detents, path
and page controls, outline and column views, rating indicators, charts, sortable
tables, wide-gamut system colors, print styles, type declarations, registry
publication.

## Sequence

Each stage is one pull request and carries a short device checklist (iPhone, iPad
and Mac, including VoiceOver).

1. **Add the foundations.** This opens as a draft holding a spike: color and type
   tokens, the document base, a button, a list, a text field, a toggle, a bar and a
   sheet on one generic page. A **direction review on real devices** follows:
   overall look, the type scale under Dynamic Type, the bar material, and the sheet
   gesture and keyboard. The review repeats until the direction is agreed; the
   remaining tokens, base styles, utilities and the foundations page then complete
   the stage.
2. **Add controls, layout, and status.**
3. **Add navigation, installed-app presentation, and view transitions.**
4. **Add presentations.**
5. **Complete the examples and prepare the first release.** Every public name is
   reviewed as a set before the first version is tagged, because names are what a
   later change would break.

The first release is ready when the four examples pass every check and the device
checklist on iPhone, iPad and Mac.

Two repository settings remain to be applied on GitHub: allow rebase merges only,
and require the CI check before merging.

## Open questions

- Whether the root text style follows the system Dynamic Type setting in Safari as
  intended. Confirmed on a device at the direction review.
- Whether the spacing rhythm reads correctly with Apple's fonts. Settled at the
  direction review.
- Whether the Vite dev server leaves the newest CSS syntax intact. Verified with
  the first browser tests.

## Checks

[AGENTS.md](AGENTS.md) describes the checks that exist. Still to come:

- **Firefox and WebKit** for every browser test; real Safari is covered by the
  device checklist. Swipes are sent through Chromium's input pipeline, so the
  other engines need their own way to drag.
- **Component tests** in Vitest's browser mode, for elements, behaviors and
  stylesheet rules, where a whole page is not needed.
- **Accessibility:** axe on every docs page and example, with axe-core as a dev
  dependency; text contrast across every role pair and theme, beyond the accents;
  non-text 3:1 under increased contrast.
- **Stylesheet rules** not yet checked: flat specificity, logical properties only,
  and no declaration that every engine drops.
- **Coexistence:** a fixture with a layered reset and foreign tokens, and the three
  ways of loading the library styling a page identically.
- **Structure and docs:** the structure rules hold, what ships is exactly the entry
  files and the shipped folders, and the names the docs reference match the
  stylesheets, modules and package manifest.
- **Navigation patterns**, as page tests, as each is built.
- **Visual review:** screenshots of the examples across appearances, widths,
  contrast, forced colors, right-to-left and text size with each pull request.
  They render without Apple's fonts, so device checks are the authority on the
  real look.

## Known limits

The docs state these where they apply.

- The web exposes no signal for Bold Text, Differentiate Without Color or the
  accessibility text sizes outside iOS, and system colors cannot follow OS releases.
- Toolbar overflow, system menus and pointer effects are built by hand or absent.
- Outside Apple platforms, fonts, pickers and scrollbars are the host's.
- A page's stylesheet does not reach into a consumer's shadow roots.
