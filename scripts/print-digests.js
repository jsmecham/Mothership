#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * List every file the package ships, from the `files` its manifest names: each
 * file named, and every file beneath each folder named, in the order of their
 * paths.
 *
 * @param {string[]} files
 * @param {string} [root]
 * @returns {string[]}
 */
export function shippedFiles(files, root = '.') {
  /** @type {string[]} */
  const found = [];
  const visit = (/** @type {string} */ path) => {
    if (statSync(`${root}/${path}`).isDirectory()) {
      for (const name of readdirSync(`${root}/${path}`)) {
        visit(`${path}/${name}`);
      }
    } else {
      found.push(path);
    }
  };
  for (const path of files) {
    visit(path);
  }
  return found.sort();
}

/**
 * Give the SHA-256 digest of each file as `sha256sum` writes it, so
 * `sha256sum --check` reads the result.
 *
 * @param {string[]} paths
 * @param {string} [root]
 * @returns {string}
 */
export function digests(paths, root = '.') {
  return paths
    .map((path) => {
      const digest = createHash('sha256')
        .update(readFileSync(`${root}/${path}`))
        .digest('hex');
      return `${digest}  ${path}\n`;
    })
    .join('');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { files } = JSON.parse(readFileSync('package.json', 'utf8'));
  process.stdout.write(digests(shippedFiles(files)));
}
