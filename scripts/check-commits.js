#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const TYPES = ['feat', 'fix', 'perf', 'refactor', 'docs', 'test', 'build', 'chore'];
const SUBJECT = /^(?<type>[a-z]+)(?:\((?<scope>[^)]*)\))?(?<bang>!)?: (?<summary>.+)$/;
const SCOPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUBJECT_LIMIT = 72;

// Git writes these subjects itself; they are judged as history, not as messages.
const FIXUP = /^(?:fixup|squash|amend)! /;

// The commonest ways a summary slips out of the imperative mood.
const NOT_IMPERATIVE =
  /^(?:add|chang|creat|fix|implement|mak|mov|remov|renam|updat|us)(?:s|es|ed|d|ing)$|^made$/;

/**
 * Report every way a commit message departs from the conventions in AGENTS.md.
 * A message with no problems returns an empty list.
 *
 * @param {string} message
 * @returns {string[]}
 */
export function checkMessage(message) {
  const lines = message
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .map((line) => line.trimEnd());
  const subject = lines[0] ?? '';

  if (FIXUP.test(subject)) {
    return [];
  }

  const match = SUBJECT.exec(subject);
  if (!match?.groups) {
    return [`subject must read "type(scope): summary": ${JSON.stringify(subject)}`];
  }

  const { type, scope, bang, summary } = match.groups;
  const body = lines.slice(1);
  const problems = [];

  if (!TYPES.includes(type)) {
    problems.push(`type "${type}" is not one of ${TYPES.join(', ')}`);
  }
  if (scope !== undefined && !SCOPE.test(scope)) {
    problems.push(`scope "${scope}" must be lowercase kebab-case`);
  }
  if (/^[A-Z]/.test(summary)) {
    problems.push('summary must start in lowercase');
  }
  if (summary.endsWith('.')) {
    problems.push('summary must not end with a period');
  }
  if (NOT_IMPERATIVE.test(summary.split(' ')[0])) {
    problems.push(`summary must be imperative: "${summary.split(' ')[0]}"`);
  }
  if (subject.length > SUBJECT_LIMIT) {
    problems.push(`subject is ${subject.length} characters; the limit is ${SUBJECT_LIMIT}`);
  }
  if (body.length > 0 && body[0] !== '') {
    problems.push('a blank line must follow the subject');
  }
  if (!body.some((line) => line !== '' && !/^[A-Za-z-]+: /.test(line))) {
    problems.push('a body must explain the change');
  }

  const breaking = body.some((line) => line.startsWith('BREAKING CHANGE: '));
  if (bang && !breaking) {
    problems.push('a "!" subject needs a "BREAKING CHANGE: " footer');
  }
  if (breaking && !bang) {
    problems.push('a "BREAKING CHANGE: " footer needs "!" in the subject');
  }

  if (body.some((line) => /^[A-Za-z-]*Session: /i.test(line))) {
    problems.push('a commit must not link to the session it was written in');
  }

  return problems;
}

/**
 * Report what keeps a commit out of finished history: a message problem, a
 * leftover fixup, or a merge.
 *
 * @param {{ message: string, parents: number }} commit
 * @returns {string[]}
 */
export function checkCommit({ message, parents }) {
  const subject = message.split('\n')[0];
  if (FIXUP.test(subject)) {
    return ['fold this fixup into the commit it corrects'];
  }
  if (parents > 1) {
    return ['history must be linear; rebase instead of merging'];
  }
  return checkMessage(message);
}

/**
 * @param {string} range
 * @returns {{ hash: string, message: string, parents: number }[]}
 */
function readRange(range) {
  const output = execFileSync('git', ['log', '--format=%H%x1f%P%x1f%B%x1e', range], {
    encoding: 'utf8',
  });
  return output
    .split('\u001e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [hash, parents, message] = entry.split('\u001f');
      return { hash, message, parents: parents.split(' ').filter(Boolean).length };
    });
}

const USAGE = `Usage:
  check-commits.js --message <file>   check one commit message (the commit-msg hook)
  check-commits.js <range>            check finished history, such as origin/main..HEAD`;

/**
 * @param {string[]} args
 * @returns {number}
 */
function main(args) {
  if (args.length === 0 || args.includes('--help')) {
    console.log(USAGE);
    return args.length === 0 ? 64 : 0;
  }

  /** @type {{ label: string, problems: string[] }[]} */
  let results;
  if (args[0] === '--message') {
    if (!args[1]) {
      console.error(USAGE);
      return 64;
    }
    results = [{ label: 'commit message', problems: checkMessage(readFileSync(args[1], 'utf8')) }];
  } else {
    results = readRange(args[0]).map((commit) => ({
      label: `${commit.hash.slice(0, 7)} ${commit.message.split('\n')[0]}`,
      problems: checkCommit(commit),
    }));
  }

  const failures = results.filter((result) => result.problems.length > 0);
  for (const { label, problems } of failures) {
    console.error(label);
    for (const problem of problems) {
      console.error(`  ${problem}`);
    }
  }
  return failures.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
