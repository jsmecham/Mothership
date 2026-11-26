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
  test: {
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
