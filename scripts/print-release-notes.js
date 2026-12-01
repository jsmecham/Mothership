#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { classify } from './next-version.js';

const SUBJECT = /^[a-z]+(?:\((?<scope>[^)]*)\))?!?: (?<summary>.*)$/;

/** The headings of a release's notes, in the order they are written. */
const SECTIONS = /** @type {const} */ ([
  ['breaking', 'Breaking changes'],
  ['feature', 'Features'],
  ['patch', 'Fixes'],
]);

/**
 * Say what a breaking commit takes from a consumer: the text of its
 * `BREAKING CHANGE:` footer, on one line.
 *
 * @param {string} message
 */
function loss(message) {
  const [, text = ''] =
    /(?:^|\n)BREAKING CHANGE: ([\s\S]*?)(?=\n\n|\n[A-Za-z][A-Za-z-]*: |$)/.exec(message) ?? [];
  const line = text.replaceAll(/\s+/g, ' ').trim();
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/**
 * Write a release's notes from the messages of its commits: what breaks, what
 * is new and what is fixed, each commit on a line under the part of the library
 * it changes. Commits that change nothing a consumer sees are left out, and a
 * release of none but those says so.
 *
 * The first version has no release before it for a change to break, so a commit
 * marked as breaking is listed there by its type alone.
 *
 * @param {string[]} messages
 * @param {{ first?: boolean }} [options]
 * @returns {string}
 */
export function releaseNotes(messages, { first = false } = {}) {
  /** @type {Record<string, string[]>} */
  const lines = { breaking: [], feature: [], patch: [] };
  for (const message of messages) {
    const kind = first
      ? classify(message.split('\n')[0]?.replace('!:', ':') ?? '')
      : classify(message);
    const subject = SUBJECT.exec(message.split('\n')[0] ?? '');
    if (kind === 'none' || !subject?.groups) {
      continue;
    }
    const { scope, summary = '' } = subject.groups;
    const what = kind === 'breaking' && loss(message) ? `${summary}. ${loss(message)}` : summary;
    lines[kind]?.push(scope ? `- **${scope}:** ${what}` : `- ${what}`);
  }
  const notes = SECTIONS.filter(([kind]) => lines[kind]?.length).map(
    ([kind, heading]) => `## ${heading}\n\n${lines[kind]?.join('\n')}\n`,
  );
  return notes.length ? notes.join('\n') : 'No change to what the library ships.\n';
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
      'Usage: print-release-notes.js [revision]\nPrint the notes of the release at a revision, HEAD unless one is given: what its commits since the release before it break, add and fix.',
    );
    return 0;
  }

  const [revision = 'HEAD'] = args;
  /** @type {string | null} */
  let before = null;
  try {
    before = git(['describe', '--tags', '--match', 'v[0-9]*', '--abbrev=0', `${revision}^`]).trim();
  } catch {
    // Nothing came before the first version, whose notes are of every commit.
  }

  const messages = git([
    'log',
    '--reverse',
    '--format=%B%x1e',
    before ? `${before}..${revision}` : revision,
  ])
    .split('\u001e')
    .map((message) => message.trim())
    .filter(Boolean);
  process.stdout.write(releaseNotes(messages, { first: before === null }));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
