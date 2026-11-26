import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    singleQuote: true,
    sortPackageJson: true,
  },
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  staged: {
    '*': 'vp check --fix',
  },
  run: {
    tasks: {
      tests: 'vp test',
    },
  },
  test: {
    // A page test loads what it tests in a browser and imports none of it, so
    // watching follows those files by name.
    forceRerunTriggers: [
      '**/package.json/**',
      '**/vite.config.*/**',
      '**/{styles,behaviors,elements,docs}/**',
      '**/tests/{fixtures,support}/**',
      '**/mothership.{css,js}',
    ],
    projects: [
      {
        test: {
          name: 'scripts',
          include: ['scripts/**/*.test.js'],
        },
      },
      {
        // Page tests drive a real browser against the files as they are on disk.
        test: {
          name: 'pages',
          include: ['tests/pages/**/*.test.js'],
          // A file keeps its state in its own browser, so the files share a process
          // and none loads the browser's driver again.
          isolate: false,
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
