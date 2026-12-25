# Mothership implementation plan

This plan is what remains to build. It evolves with the work: a commit that
builds, changes, adds or drops planned work updates the plan in the same commit,
so it always describes what remains from that commit forward. Finished work leaves
the plan and is described by the docs.

[README.md](README.md) says what Mothership is and what it targets.
[AGENTS.md](AGENTS.md) holds the principles, sources and conventions the plan
builds on.

## Project structure

```
mothership.css          entry: the layer order, then one import per stylesheet
mothership.js           entry: registers every element, installs every behavior
styles/
  tokens.css  base.css  layout.css  controls.css  navigation.css
  presentation.css  status.css  charts.css  transitions.css  utilities.css
elements/
  anchored-popover.js  copy-button.js  interval-grid.js  refresh-control.js
  segment-gauge.js  timeline-list.js
charts/
  line-chart.js  category-chart.js  distribution-chart.js  spark-line.js
                          the chart elements
  chart-element.js  picture.js  data-table.js  legend.js  axis.js  marks.js
  ranges.js  references.js  scroller.js  text-measure.js  svg.js
                          what the elements share in drawing
  series.js  gap.js  scale.js  ticks.js  time-ticks.js  band.js  extent.js
  limit.js  path.js  marker.js  downsample.js  labels.js  nearest.js
  cursor.js  present.js  view.js  distribution.js  table.js
                          the pure modules: types, scales, paths and data
behaviors/
  button.js  checkbox.js  menu.js  navigation.js  page-control.js  scrolling.js
  sheet.js  sidebar.js  slider.js  text-field.js  tooltip.js
glyphs/
  check-circle.svg  exclamation-circle.svg  xmark-circle.svg

brand/
  mark.svg  logotype.svg  and their variants, each with an -on-dark twin
  icon.svg  app-icon.svg  the mark on its own ground, for a tab and a home screen
  app-icon-<size>.png     the app icon rendered once, where a platform takes no SVG

docs/  index.html  get-started.html  brand.html
  docs.css  docs.js  highlight.js  samples.js  site.js
                          the site's own styles and JavaScript
  foundations/<topic>.html  components/<category>.html
  examples/index.html     the examples, and a page for each
  examples/<name>.html    an example run or opened, and how it is made
  examples/<name>/        an example that is an app of its own
tests/
  pages/<name>.test.js    page tests, run against the plain static server
  modules/<name>.test.js  module tests of the charts' pure modules, under Node
  fixtures/<name>.html  fixtures/<name>.js
                          a fixture, and the data of an element that draws it
  support/
scripts/
  <verb-noun>.js  <verb-noun>.test.js

404.html                the docs site's page for an address that leads nowhere
cloudflare.config.ts  .assetsignore  _headers  _redirects
                        the docs site's deployment
```

The two entry files and `styles/`, `elements/`, `charts/`, `behaviors/` and `glyphs/` are
everything a browser loads and everything the package publishes.

## Still to build

### Foundations

- The standard text-scale opt-in, so engines other than Safari on iPhone and iPad
  follow the system text size.
- Forced colors on the docs site's own pieces, such as the overview's scenes and
  the color swatches; the library's components are done.
- Continuous corners through `corner-shape`, which Firefox draws round.

### Components

- A place for tips in an example.
- A place for the charts in an example: the Storage example's use over time,
  as a line chart beside its gauges.
- A place for metrics and a dashboard in an example: the Storage example's
  figures at a glance, as a row of metrics beside its use over time in a
  dashboard, above its lists.
- An app shell under one app element as well as under the body. The tab bar,
  sidebar and toolbar are laid out from the body's direct children, so an app
  whose root is a custom element renders them beside itself rather than inside.

### Docs

- The three ways of loading the library: the two entry files as they are, files
  linked one by one with their own content hashes and integrity, and the files
  joined in a stated order into one to hash, inline or serve.
- An optional import-map snippet for the subpath exports.

### Checks

[AGENTS.md](AGENTS.md) describes the checks that exist. Still to come:

- **Firefox** for every browser test; real Safari is covered on devices. Swipes
  are sent through Chromium's input pipeline, so another engine needs its own way
  to drag.
- **Component tests** in Vitest's browser mode, for elements, behaviors and
  stylesheet rules, where a whole page is not needed.
- **Accessibility:** text contrast across every role pair and theme, beyond the
  accents; non-text 3:1 under increased contrast. Under forced colors axe reads
  the colors a page asked for and not the ones a person chose, so it cannot
  judge that mode; each component's own test holds it there.
- **Stylesheet rules** not yet checked: flat specificity, logical properties only,
  and no declaration that every engine drops.
- **Coexistence:** a fixture with a layered reset and foreign tokens, and the three
  ways of loading the library styling a page identically.
- **Structure and docs:** the structure rules hold, and the names the docs
  reference match the stylesheets, modules and package manifest.
- **Visual review:** screenshots of the examples across appearances, widths,
  contrast, forced colors, right-to-left and text size with each pull request.
  They render without Apple's fonts, so device checks are the authority on the
  real look.

### Distribution

- The public npm registry, after GitHub Packages, which also puts the files on the
  public CDNs.

## Sequence

1. **Tag the first version.** It is ready when the five examples pass every check
   and have been looked at on an iPhone, an iPad and a Mac, with VoiceOver.

What is still to build follows in the order it is taken up. A component is
complete when it has every applicable state (rest, hover, pressed, focus,
selected, disabled, invalid, busy), every adaptation the adaptive-by-default
principle names, a working form without script, tests for the checkable guidance,
and a place in an example.

Candidates for later, added to the plan when we take them up: tab views, combo
boxes, token fields, steppers, context menus, submenus, path controls, outline and
column views, rating indicators, sortable tables, wide-gamut system colors, print
styles, declaration files beside each module, a toolbar that moves the items that
do not fit into its More menu by itself, a toolbar that is the draggable title bar
of an app installed on a desktop, a recipe for starting an installed app offline,
and transitions within a page for a list that changes or an appearance that
switches.

## Open questions

- Whether a sheet's curve and duration, and the dimming behind it, match the
  system's in the light and the dark appearance, and whether a sheet let go
  mid-swipe should carry on at the finger's speed as the system's does. Measured
  from a recording of a device.
- How far a floating sheet is set in from the screen's edges, and whether its
  corners follow the screen's; where a full-height sheet's top stops below the
  status bar; and whether the page behind a full-height sheet recedes, as it
  appears to on a device. Apple's documentation states none of them. Measured
  from a device.
- Whether the thin glass of toolbar items, menus and action sheets keeps its words
  legible over any page beneath it. Over a black page in the light appearance a
  destructive menu item falls near 2.6:1, and over a white page in the dark near
  1.5:1, with ordinary items near 3.2:1; opaque glass would lose what shows
  through it.
- Whether the hard scroll edge is a drawn hairline, as built, or the crisp end of
  the blur. Compared with a device.
- Whether the tab bar's look matches the system's. It is drawn before the system's
  has been measured from a device.
- Whether control sizes take the 28, 32, 44, 52 and 64 points the Human Interface
  Guidelines list for visionOS. Decided with device values in hand.
- Whether the page of an installed app reaches under the status bar on an iPhone
  without the status bar style, and what color the clock then takes. Checked on a
  device.
- Whether a docs page titled with a Human Interface Guidelines category, longer
  than the 15 characters those guidelines ask of a title, keeps that name.
- Whether Safari reveals a page without its transition while the page's module
  script is still loading its imports, as Chromium sometimes does. Checked on a
  device.
- Whether a swipe back through a navigation stack in Safari shows the page kept
  beneath as the swipe is made, and is followed by no second transition. Checked on
  a device.
- Whether a navigation stack keeps the tab bar and the sidebar themselves from
  page to page, with what a person scrolled and opened in them, rather than
  setting down each page's own.
- Whether a navigation stack loads a page ahead of the tap that asks for it.
- Whether a held toolbar's move matches the system's: how far its titles travel,
  how much the page beneath dims, and whether its back button should carry the
  title it replaces. Measured from a recording of a device.
- Whether the spokes of a refresh control appear over a pull as the system's do.
  Measured from a recording of a device.
- Whether the root text style follows the system Dynamic Type setting in Safari as
  intended. Confirmed on a device.
- Whether the spacing rhythm reads correctly with Apple's fonts. Settled on a
  device.
- Whether Firefox paints the check, which is a pseudo-element of the checkbox
  itself; Safari does. Confirmed by the first tests in Firefox.
- Which engines honor the text-scale opt-in, and from which version. Checked when
  it is added.

## Known limits

The docs state these where they apply.

- The web exposes no signal for Bold Text, Differentiate Without Color or the
  accessibility text sizes outside iOS, and system colors cannot follow OS releases.
- Toolbar overflow, system menus and pointer effects are built by hand or absent.
- A page cannot take over a scroll the browser has begun, so a refresh control is
  pulled by a touch that starts with its content at the top. One that scrolls
  there first refreshes only through Safari's own bounce, and only where the
  content is the first thing in its scroller. No haptic tap marks a refresh, which
  the web cannot ask of an iPhone.
- Outside Apple platforms, fonts, pickers and scrollbars are the host's.
- A page's stylesheet does not reach into a consumer's shadow roots.
