#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const FIRST_VERSION = '0.1.0';
const SUBJECT = /^(?<type>[a-z]+)(?:\((?<scope>[^)]*)\))?(?<bang>!)?: /;

/** The scopes of what the package leaves out, which no consumer sees. */
const UNSHIPPED = new Set(['site', 'ci', 'repo']);

/**
 * Name the strongest change a commit message makes: breaking, a feature, a
 * patch-level change, or none. A change to the docs site, the checks or the
 * repository is none, since the package does not ship it.
 *
 * @param {string} message
 * @returns {'breaking' | 'feature' | 'patch' | 'none'}
 */
export function classify(message) {
  const match = SUBJECT.exec(message);
  if (!match?.groups || UNSHIPPED.has(match.groups.scope ?? '')) {
    return 'none';
  }
  if (match.groups.bang || /^BREAKING CHANGE: /m.test(message)) {
    return 'breaking';
  }
  if (match.groups.type === 'feat') {
    return 'feature';
  }
  if (match.groups.type === 'fix' || match.groups.type === 'perf') {
    return 'patch';
  }
  return 'none';
}

/**
 * Compute the version that follows `current` after the given commit messages,
 * or `null` when none of them warrants a release. Before 1.0.0 a breaking
 * change moves the minor and everything else the patch, so the major stays at
 * zero until 1.0.0 is declared.
 *
 * @param {string} current
 * @param {string[]} messages
 * @returns {string | null}
 */
export function nextVersion(current, messages) {
  const changes = new Set(messages.map(classify));
  const [major, minor, patch] = current.split('.').map(Number);
  const stable = major >= 1;

  if (changes.has('breaking')) {
    return stable ? `${major + 1}.0.0` : `0.${minor + 1}.0`;
  }
  if (changes.has('feature')) {
    return stable ? `${major}.${minor + 1}.0` : `0.${minor}.${patch + 1}`;
  }
  if (changes.has('patch')) {
    return `${major}.${minor}.${patch + 1}`;
  }
  return null;
}

/**
 * @param {string[]} args
 * @returns {string}
 */
function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

/**
 * @param {string[]} args
 * @returns {number}
 */
function main(args) {
  if (args.includes('--help')) {
    console.log(
      'Usage: next-version.js\nPrint the version the commits since the last release call for.',
    );
    return 0;
  }

  let tag;
  try {
    tag = git(['describe', '--tags', '--match', 'v[0-9]*', '--abbrev=0']).trim();
  } catch {
    console.log(FIRST_VERSION);
    return 0;
  }

  const messages = git(['log', '--format=%B%x1e', `${tag}..HEAD`])
    .split('\u001e')
    .map((message) => message.trim())
    .filter(Boolean);
  const next = nextVersion(tag.slice(1), messages);
  if (next === null) {
    console.error(`No commit since ${tag} calls for a release.`);
    return 1;
  }
  console.log(next);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
