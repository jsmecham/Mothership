import { describe, expect, it } from 'vite-plus/test';
import { checkCommit, checkMessage } from './check-commits.js';

const body = '\n\nSheets could not be dismissed by keyboard.';

describe('checkMessage', () => {
  it.each([
    `feat(sheet): dismiss sheets with the escape key${body}`,
    `fix: keep the focus ring visible in forced colors${body}`,
    `build(ci): run checks for pull requests${body}\n\nCo-Authored-By: Claude <noreply@anthropic.com>`,
    `feat(tokens)!: rename the accent token${body}\n\nBREAKING CHANGE: --tint is now --accent.`,
    'fixup! feat(sheet): dismiss sheets with the escape key',
  ])('accepts %j', (message) => {
    expect(checkMessage(message)).toEqual([]);
  });

  it.each([
    ['Add the sheet', 'subject must read'],
    [`feature(sheet): add the sheet${body}`, 'type "feature"'],
    [`feat(Sheet): add the sheet${body}`, 'scope "Sheet"'],
    [`feat(sheet): Add the sheet${body}`, 'start in lowercase'],
    [`feat(sheet): add the sheet.${body}`, 'end with a period'],
    [`feat(sheet): adds the sheet${body}`, 'must be imperative'],
    [`feat(sheet): added the sheet${body}`, 'must be imperative'],
    [`feat(sheet): ${'add a very long summary '.repeat(4).trim()}${body}`, 'the limit is 72'],
    ['feat(sheet): add the sheet\nSheets could not be dismissed.', 'blank line must follow'],
    ['feat(sheet): add the sheet', 'a body must explain'],
    [
      'feat(sheet): add the sheet\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
      'a body must explain',
    ],
    [`feat(tokens)!: rename the accent token${body}`, 'needs a "BREAKING CHANGE: " footer'],
    [
      `feat(tokens): rename the accent token${body}\n\nBREAKING CHANGE: --tint is gone.`,
      'needs "!" in the subject',
    ],
    [
      `feat(sheet): add the sheet${body}\n\nClaude-Session: https://example.com/session_1`,
      'must not link to the session',
    ],
  ])('rejects %j', (message, problem) => {
    expect(checkMessage(message).join('\n')).toContain(problem);
  });

  it('ignores the comment lines git adds to a message file', () => {
    expect(checkMessage(`fix: keep the focus ring visible${body}\n# Please enter the`)).toEqual([]);
  });
});

describe('checkCommit', () => {
  const message = `feat(sheet): dismiss sheets with the escape key${body}`;

  it('accepts a well-formed commit with one parent', () => {
    expect(checkCommit({ message, parents: 1 })).toEqual([]);
  });

  it('accepts the root commit', () => {
    expect(checkCommit({ message, parents: 0 })).toEqual([]);
  });

  it('rejects a leftover fixup', () => {
    expect(checkCommit({ message: `fixup! ${message}`, parents: 1 })).toEqual([
      'fold this fixup into the commit it corrects',
    ]);
  });

  it('rejects a merge', () => {
    expect(checkCommit({ message, parents: 2 })).toEqual([
      'history must be linear; rebase instead of merging',
    ]);
  });
});
