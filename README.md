# Mothership

Mothership, affectionately named for Apple Park, is a standards-oriented web
component and design-system library that answers "how would Apple build this for the
web?": pure CSS, JavaScript and web standards, with no runtime dependencies and no
bundler.

Building an app-like site that feels at home on Apple devices means either a heavy
framework or hand-rolling the same tokens, controls, sheets and navigation for each
project. Mothership is that work done once, generically.

## Design target

An app-like site in Safari on Apple devices, of the class of Apple's own web apps.
Everywhere else it is functional and unbroken, with that platform's own fonts and
native controls.

Not in scope: marketing pages, framework wrappers, and application behavior such as
routing, data and autosave.

## What it holds

The foundations: tokens, Dynamic Type, plain HTML, utilities and layout. The
components: buttons, toggles, text fields, lists, a toolbar, sheets, and transitions
between pages.

- [docs/index.html](docs/index.html) introduces the library and links to its
  documentation: getting started, the foundations, and the components grouped as
  the Human Interface Guidelines group them.
- [PLAN.md](PLAN.md) describes what remains to be built and in what order.
- [AGENTS.md](AGENTS.md) holds the principles and conventions every change follows.

## Independence

Mothership follows Apple's published Human Interface Guidelines and the practice of
Apple's own websites. It is an independent project, not affiliated with or endorsed
by Apple, and it ships no Apple fonts, symbols, artwork or code.

## License

[MIT](LICENSE)
