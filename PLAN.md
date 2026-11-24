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
  sheet.js  navigation.js  scrolling.js

brand/
  mark.svg  logotype.svg  and their variants, each with an -on-dark twin
  icon.svg  app-icon.svg  the mark on its own ground, for a tab and a home screen
  app-icon-<size>.png     the app icon rendered once, where a platform takes no SVG

docs/  index.html  get-started.html  brand.html
  docs.css  docs.js  site.js   the site's own styles and JavaScript
  foundations/<topic>.html  components/<category>.html
  examples/index.html     the examples, and a page for each
  examples/<name>.html    an example run or opened, and how it is made
  examples/<name>/        an example that is an app of its own
tests/
  <name>.test.js          component tests, run in the browser
  pages/<name>.test.js    page tests, run against the plain static server
  fixtures/<name>.html
  support/
scripts/
  <verb-noun>.js  <verb-noun>.test.js

404.html                the docs site's page for an address that leads nowhere
cloudflare.config.ts  .assetsignore  _headers  _redirects
                        the docs site's deployment
```

The two entry files and `styles/`, `elements/` and `behaviors/` are everything a
browser loads and everything the package publishes.

## Design

The foundations are built: layers, tokens, Dynamic Type, spacing, text layout, glass
and materials, motion and the environment. The docs describe them. What follows is
the design of what remains, and of what is built but has no page of its own yet.

### Foundations still to come

- The standard text-scale opt-in, so engines other than Safari on iPhone and iPad
  follow the system text size.
- The HIG's increased-contrast variants for every system color; only green has
  one.
- Forced colors mapped to system color keywords throughout; checkboxes, radios
  and the switch already fall back to native rendering.
- Continuous corners where an engine supports them.

### Touch and sheets

- **Targets.** 44px wherever any pointer is coarse and 28px otherwise, extended
  invisibly where the visual is smaller, with the HIG's spacing between targets.
- **Response.** Pressed feedback starts on pointer down, and hover styles apply
  only where hover exists.
- **Sheet exit.** A sheet leaves with the motion it arrived with, however it is
  closed: its buttons, its form, Escape, a tap outside or a swipe. Engines that
  can transition `overlay` do this in CSS alone; elsewhere the sheet behavior
  holds the sheet open until its exit has played, and without script it closes
  at once.
- **Sheet detents.** A sheet presented from the bottom edge rests at large, its
  full height, or at medium, about half the screen; `data-detent` names the one it
  opens at. A sheet with a detent and a grabber is resizable: it moves between the
  two when its handle (the grabber or the sheet's bar) is dragged, and returns to
  its opening detent once closed. Its content scrolls in place at either height.
  Native sheets also grow when their content is scrolled; Mothership keeps
  scrolling and resizing apart, so a drag does the same thing a wheel does.
- **Grabber.** The grabber is a labelled button and appears only on a sheet that
  can resize. A tap, or its activation by keyboard or VoiceOver, moves the sheet
  to its other detent, and it reports the sheet as expanded or not. It is hidden on
  a sheet with one resting height, on one presented in the center, and without
  script.
- **Sheet gesture.** A sheet dismisses by swipe, tracking the finger and leaving
  from where it is let go.
- **Keeping a sheet open.** Every way of dismissing a sheet without confirming it
  (Escape, a tap outside, a swipe, a Cancel button that requests the close) raises
  the platform's `cancel` event first. A page that prevents it keeps the sheet
  open, and a swiped sheet springs back; that is where a page asks before
  discarding unsaved changes. A button that closes outright, and the sheet's own
  form, are not asked.
- **Sheet actions.** A sheet's bar holds Cancel on its leading edge and the
  confirming action on its trailing edge. The confirming action has the primary
  role: it is filled with the accent, submits the sheet's form, and answers
  Return. The bar is set further in than a page bar, clear of the sheet's corners.
- **Sheet focus.** A sheet's title carries `tabindex="-1"` and `autofocus`, so
  opening the sheet focuses its title: no control shows a focus ring and no
  keyboard rises until one is chosen, and Tab moves to the next control.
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

| Pattern             | Use                                                                        | Source               |
| ------------------- | -------------------------------------------------------------------------- | -------------------- |
| Tab bar             | Up to five top-level sections; bottom edge when compact, top when regular  | HIG                  |
| Sidebar             | Many destinations or two levels of hierarchy; hideable, shown when regular | HIG                  |
| Tab bar and sidebar | One landmark that offers both, with a control to switch                    | HIG                  |
| Toolbar             | A title, one prominent action on the trailing side, at most three groups   | HIG                  |
| Local bar           | A pinned bar with underline tabs, beneath a site header                    | Apple's web practice |

A tab bar takes the bottom edge in an installed app. In a browser tab it sits at
the top, clear of mobile Safari's own toolbar.

The toolbar is built: its title waits for the page's own title to scroll away, its
back button returns to the page before, and content passes beneath it under a hard
scroll edge, or a soft one where a toolbar asks for it. Still to come for it: a
More menu for items that do not fit.

The site header is built: the site's name and its sections at the top of a page
that is read more than it is operated, scrolling away with the page or pinned
above it.

### Installed web apps

- In standalone display the layout owns the screen: bars extend under the status
  bar and home indicator, the tab bar takes the bottom edge, and on desktop the
  toolbar is the draggable title bar.
- The documented page head covers the manifest, icons, theme color per appearance
  and the status bar style. The examples are installable.
- No service worker is required or shipped; the docs give a recipe for offline
  start.

### View transitions

Transitions between pages are built: a move from an index page to a page beneath it
pushes, the way back pops, and a move between neighbors dissolves. A toolbar's back
button pops wherever it leads. A toolbar travels with its page: a browser cannot
hold a blurred surface still while the page beneath it moves. Still to come:

- **Sheets across pages.** A page presented as a sheet rises from the bottom edge.
- **Within a page.** List changes, disclosure and appearance switches animate where
  it helps continuity.
- **Declared direction.** A way for a link to name its direction where the folder
  structure does not say it.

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

| Area         | Components                                                                                                                                                                                                                                                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Controls     | Buttons (plain, bordered, tinted, prominent; primary, cancel and destructive roles; toggle-style; an activity indicator), text fields with hint, error and a clear button, text views, search fields, pop-up buttons, toggles (switch, checkbox with a mixed state, radio), segmented controls, sliders, pickers and color wells |
| Layout       | Page container, stack, row, grid; lists (grouped, plain), boxes, tables, disclosure controls                                                                                                                                                                                                                                     |
| Navigation   | The patterns above                                                                                                                                                                                                                                                                                                               |
| Presentation | Sheets, alerts, action sheets, popovers (a sheet when compact), menus, pull-down buttons                                                                                                                                                                                                                                         |
| Status       | Progress and activity indicators, gauges, notices, badges, empty states, copy button                                                                                                                                                                                                                                             |
| Icons        | A sizing and alignment contract for any SVG set; the few glyphs components need are drawn in CSS                                                                                                                                                                                                                                 |
| Examples     | Generic apps that exercise everything: settings, sign-in, a simple dashboard; Reminders, the list and detail, takes each new component as it is built                                                                                                                                                                            |
| Docs         | The page head for an installed app; a section on its topic's page for each component as it is built; syntax highlighting for code samples                                                                                                                                                                                        |

A component is complete when it has every applicable state (rest, hover, pressed,
focus, selected, disabled, invalid, busy), every adaptation the adaptive-by-default
principle names, a working form without script, tests for
the checkable guidance, and a place in an example.

Candidates for later, added to the plan when we take them up: tab views, tooltips
and tips, combo boxes, token fields, steppers, context menus, path
and page controls, outline and column views, rating indicators, charts, sortable
tables, wide-gamut system colors, print styles, type declarations, registry
publication.

## Sequence

Each stage is one pull request and carries a short device checklist (iPhone, iPad
and Mac, including VoiceOver). Its look is reviewed on real devices as it is
built, and the review repeats until the direction is agreed.

1. **Add controls, layout, and status.**
2. **Add navigation, installed-app presentation, and view transitions.**
3. **Add presentations**: what remains beside the sheet.
4. **Complete the examples and prepare the first release.** Every public name is
   reviewed as a set before the first version is tagged, because names are what a
   later change would break.

The first release is ready when the four examples pass every check and the device
checklist on iPhone, iPad and Mac.

Two repository settings remain to be applied on GitHub: allow rebase merges only,
and require the CI check before merging.

## Open questions

- Whether a sheet's curve and duration, and the dimming behind it, match the
  system's in the light and the dark appearance, and whether a sheet let go
  mid-swipe should carry on at the finger's speed as the system's does. Measured
  from a recording of a device.
- Whether the hard scroll edge is a drawn hairline, as built, or the crisp end of
  the blur. Compared with a device.
- Whether control sizes take the 28, 32, 44, 52 and 64 points the Human Interface
  Guidelines list for visionOS. Decided with device values in hand.
- Whether a docs page titled with a Human Interface Guidelines category, longer
  than the 15 characters those guidelines ask of a title, keeps that name.
- Whether Safari reveals a page without its transition while the page's module
  script is still loading its imports, as Chromium sometimes does. Checked on a
  device.
- Whether the root text style follows the system Dynamic Type setting in Safari as
  intended. Confirmed on a device at the direction review.
- Whether Firefox paints the check, which is a pseudo-element of the checkbox
  itself; Safari does. Confirmed by the first tests in Firefox.
- Which engines honor the text-scale opt-in, and from which version. Checked when
  it is added.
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
