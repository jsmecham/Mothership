import { describe, expect, it } from 'vite-plus/test';
import { classify, nextVersion } from './next-version.js';

const feat = 'feat(sheet): dismiss sheets by swipe';
const fix = 'fix(sheet): keep actions above the keyboard';
const perf = 'perf(list): skip offscreen rows';
const docs = 'docs(site): describe the page head';
const breaking = 'feat(tokens)!: rename the accent token\n\nBREAKING CHANGE: --tint is --accent.';
const breakingByFooter = 'refactor(tokens): rename a token\n\nBREAKING CHANGE: --tint is --accent.';

describe('classify', () => {
  it.each([
    [feat, 'feature'],
    [fix, 'patch'],
    [perf, 'patch'],
    [docs, 'none'],
    [breaking, 'breaking'],
    [breakingByFooter, 'breaking'],
    ['Merge branch main', 'none'],
    ['feat(site): add the Account example', 'none'],
    ['fix(ci): run the page tests in WebKit', 'none'],
    ['fix(repo): ignore the editor folder', 'none'],
  ])('reads %j as %s', (message, change) => {
    expect(classify(message)).toBe(change);
  });
});

describe('nextVersion', () => {
  it('keeps the major at zero before 1.0.0', () => {
    expect(nextVersion('0.3.4', [breaking])).toBe('0.4.0');
    expect(nextVersion('0.3.4', [feat])).toBe('0.3.5');
    expect(nextVersion('0.3.4', [fix])).toBe('0.3.5');
    expect(nextVersion('0.3.4', [perf])).toBe('0.3.5');
  });

  it('follows semantic versioning from 1.0.0', () => {
    expect(nextVersion('1.3.4', [breaking])).toBe('2.0.0');
    expect(nextVersion('1.3.4', [feat])).toBe('1.4.0');
    expect(nextVersion('1.3.4', [fix])).toBe('1.3.5');
    expect(nextVersion('1.3.4', [perf])).toBe('1.3.5');
  });

  it('applies the strongest change once', () => {
    expect(nextVersion('0.3.4', [fix, breaking, feat, breakingByFooter])).toBe('0.4.0');
    expect(nextVersion('1.3.4', [fix, feat, docs])).toBe('1.4.0');
  });

  it('calls for no release when nothing user-facing changed', () => {
    expect(nextVersion('0.3.4', [docs, 'chore: tidy'])).toBeNull();
    expect(nextVersion('0.3.4', [])).toBeNull();
  });
});
