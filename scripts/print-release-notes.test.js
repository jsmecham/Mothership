import { describe, expect, it } from 'vite-plus/test';
import { releaseNotes } from './print-release-notes.js';

const trailers = '\n\nCo-Authored-By: Someone <someone@example.com>';
const feat = `feat(sheet): dismiss sheets by swipe\n\nA sheet had no gesture.${trailers}`;
const fix = 'fix(sheet): keep actions above the keyboard';
const perf = 'perf(list): skip offscreen rows';
const plain = 'feat: add the icon contract';
const docs = 'docs(site): describe the page head';
const breaking = `refactor(tokens)!: rename the accent token\n\nNames are settled.\n\nBREAKING CHANGE: the custom property --tint\nis now --accent.${trailers}`;

describe('the notes of a release', () => {
  it('say what breaks, then what is new, then what is fixed', () => {
    expect(releaseNotes([fix, feat, breaking, perf])).toBe(
      [
        '## Breaking changes',
        '',
        '- **tokens:** rename the accent token. The custom property --tint is now --accent.',
        '',
        '## Features',
        '',
        '- **sheet:** dismiss sheets by swipe',
        '',
        '## Fixes',
        '',
        '- **sheet:** keep actions above the keyboard',
        '- **list:** skip offscreen rows',
        '',
      ].join('\n'),
    );
  });

  it('leave out a heading with nothing under it, and a commit a consumer does not see', () => {
    expect(releaseNotes([docs, fix])).toBe(
      '## Fixes\n\n- **sheet:** keep actions above the keyboard\n',
    );
  });

  it('write a commit that spans the library without a part', () => {
    expect(releaseNotes([plain])).toBe('## Features\n\n- add the icon contract\n');
  });

  it('keep a breaking change out of the other headings, whatever its type', () => {
    const notes = releaseNotes(['feat(list)!: drop the plain list\n\nBREAKING CHANGE: use list.']);
    expect(notes).toContain('## Breaking changes');
    expect(notes).not.toContain('## Features');
  });

  it('list a breaking change of the first version by its type, since nothing came before to break', () => {
    const renamed = 'feat(list)!: drop the plain list\n\nBREAKING CHANGE: use list.';
    expect(releaseNotes([breaking, renamed, fix], { first: true })).toBe(
      [
        '## Features',
        '',
        '- **list:** drop the plain list',
        '',
        '## Fixes',
        '',
        '- **sheet:** keep actions above the keyboard',
        '',
      ].join('\n'),
    );
  });

  it('say so when nothing a consumer sees has changed', () => {
    expect(releaseNotes([docs])).toBe('No change to what the library ships.\n');
  });
});
