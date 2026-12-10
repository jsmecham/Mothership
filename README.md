<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/logotype-on-dark.svg">
  <img src="brand/logotype.svg" alt="" width="258" height="40">
</picture>

# Mothership

Mothership is a lightweight design system that feels at home on Apple platforms,
built on web standards and accessible by default. It is pure CSS, JavaScript and web
standards, with no runtime dependencies and no bundler.

Building an app-like site that feels native to the device in hand means either a
heavy framework or hand-rolling the same tokens, controls, sheets and navigation for
each project. Mothership is that work done once, generically.

## Design target

An app-like site on a phone, tablet or desktop, touch first, built against the
browser versions [AGENTS.md](AGENTS.md) names. Everywhere else it is functional and
unbroken, with that platform's own fonts and native controls.

Not in scope: marketing pages, framework wrappers, and application behavior such as
routing, data and autosave.

## What it holds

The foundations: tokens, Dynamic Type, plain HTML, icons, utilities and layout. The
components: controls, from buttons and toggles to text fields, sliders and pickers,
and copy buttons; lists, timeline lists, tables, disclosure controls and glass
strips; a toolbar, a tab bar, a sidebar, a site header, a local bar and search
fields; sheets, popovers, anchored popovers, menus, action sheets, alerts, and
pages with page controls; progress indicators, gauges, segment gauges, interval
grids, badges, status labels, notices and empty states; line, category and
distribution charts and spark lines, drawn from the data a page gives; and
transitions between pages. Five examples put them to work as small apps.

- [docs/index.html](docs/index.html), published at
  <https://mothership.style/>, introduces the library and links to its
  documentation: getting started, the foundations, and the components grouped as
  the Human Interface Guidelines group them.
- [brand](brand) holds the mark and the logotype as SVG artwork, each drawn once for
  light grounds and once for dark, and the icons that carry the mark on a ground of
  its own. [docs/brand.html](docs/brand.html) shows every form and gives the rules
  for using them.
- [PLAN.md](PLAN.md) describes what remains to be built and in what order.
- [AGENTS.md](AGENTS.md) holds the principles and conventions every change follows.

## Independence

Mothership is an independent open-source project. [AGENTS.md](AGENTS.md) names the
published guidelines and measured practice each value comes from, and the library
ships no third-party fonts, symbols, artwork or code.

## License

[MIT](LICENSE)
