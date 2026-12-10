import { describe, expect, it } from 'vite-plus/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { digests, shippedFiles } from './print-digests.js';

const { files } = JSON.parse(readFileSync('package.json', 'utf8'));

describe('the digests of a release', () => {
  it('cover the two entry files and every file of the shipped folders, and nothing else', () => {
    const shipped = shippedFiles(files);
    expect(shipped).toContain('mothership.css');
    expect(shipped).toContain('mothership.js');
    expect(shipped).toContain('styles/tokens.css');
    expect(shipped).toContain('behaviors/sheet.js');
    expect(shipped).toContain('elements/copy-button.js');
    expect(shipped).toContain('charts/line-chart.js');
    expect(shipped).toContain('glyphs/check-circle.svg');
    expect(shipped.filter((path) => /^(docs|tests|scripts)\//.test(path))).toEqual([]);
    expect(shipped).toEqual([...shipped].sort());
  });

  it('are what the package holds, beside the files npm adds itself', () => {
    const packed = JSON.parse(
      execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
        encoding: 'utf8',
      }),
    )[0].files.map((/** @type {{ path: string }} */ file) => file.path);
    const own = packed.filter(
      (/** @type {string} */ path) => !/^(package\.json|README\.md|LICENSE)$/.test(path),
    );
    expect(own.sort()).toEqual(shippedFiles(files));
  });

  it('are written as sha256sum writes them', () => {
    const lines = digests(['LICENSE']).split('\n');
    expect(lines[0]).toMatch(/^[0-9a-f]{64} {2}LICENSE$/);
    expect(lines[1]).toBe('');
  });
});
