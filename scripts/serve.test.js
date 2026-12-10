import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { POLICY, serve } from './serve.js';

describe('serve', () => {
  /** @type {{ url: string, close: () => Promise<void> }} */
  let server;
  /** @type {string} */
  let root;

  beforeAll(async () => {
    const parent = mkdtempSync(join(tmpdir(), 'serve-'));
    root = join(parent, 'root');
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'page.css'), 'body { color: red }');
    writeFileSync(join(root, 'icon.png'), 'not really an image');
    writeFileSync(join(root, 'docs', 'index.html'), '<!doctype html><title>Docs</title>');
    writeFileSync(join(parent, 'secret.txt'), 'outside the root');
    server = await serve(root);
  });

  afterAll(() => server.close());

  it('serves a file untouched, under the strict policy', async () => {
    const response = await fetch(`${server.url}/page.css`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/css; charset=utf-8');
    expect(response.headers.get('content-security-policy')).toBe(POLICY);
    expect(await response.text()).toBe('body { color: red }');
  });

  it('serves an image as its own type', async () => {
    const response = await fetch(`${server.url}/icon.png`);
    expect(response.headers.get('content-type')).toBe('image/png');
  });

  it('serves the index page of a directory', async () => {
    const response = await fetch(`${server.url}/docs/`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
  });

  it('answers 404 for a missing file', async () => {
    expect((await fetch(`${server.url}/missing.css`)).status).toBe(404);
  });

  it('answers 404 for an address that does not decode, and goes on serving', async () => {
    expect((await fetch(`${server.url}/%E0.css`)).status).toBe(404);
    expect((await fetch(`${server.url}/page.css`)).status).toBe(200);
  });

  it("answers a missing file with the root's 404.html, where it has one", async () => {
    writeFileSync(join(root, '404.html'), '<!doctype html><title>Nowhere</title>');
    const response = await fetch(`${server.url}/docs/missing.html`);
    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('content-security-policy')).toBe(POLICY);
    expect(await response.text()).toContain('Nowhere');
    rmSync(join(root, '404.html'));
  });

  it('never serves a file outside its root', async () => {
    expect((await fetch(`${server.url}/%2e%2e/secret.txt`)).status).toBe(404);
    expect((await fetch(`${server.url}/docs/..%2f..%2fsecret.txt`)).status).toBe(404);
  });

  it('serves under the policy the deployed site declares, less its analytics', () => {
    // The deployed site also loads the analytics script and lets it report home.
    const deployed = POLICY.replace(
      "script-src 'self'",
      "script-src 'self' https://static.cloudflareinsights.com; connect-src 'self'",
    );
    expect(deployed).not.toBe(POLICY);
    expect(readFileSync('_headers', 'utf8')).toContain(`  Content-Security-Policy: ${deployed}\n`);
  });
});
