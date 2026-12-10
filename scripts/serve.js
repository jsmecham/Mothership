#!/usr/bin/env node
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

/**
 * The policy every page is served under. It allows nothing inline and nothing
 * from elsewhere, which is the strictest a page built with the library can ask
 * for.
 */
export const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "manifest-src 'self'",
  "require-trusted-types-for 'script'",
].join('; ');

/**
 * Serve the files under `root` exactly as they are on disk, under the strict
 * policy. Nothing is transformed, so a page loads what a consumer would ship.
 * An address with no file gets the root's `404.html` and a 404 status, as the
 * deployed site answers it.
 *
 * @param {string} root
 * @param {number} [port] Any free port when omitted.
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export function serve(root, port = 0) {
  const base = resolve(root);
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    let path;
    try {
      path = decodeURIComponent(pathname);
    } catch {
      // An address that does not decode names no file: no name holds a null.
      path = '/\0';
    }
    let file = resolve(base, `.${path}`);
    if (existsSync(file) && statSync(file).isDirectory()) {
      file = resolve(file, 'index.html');
    }

    const inside = file === base || file.startsWith(base + sep);
    const found = inside && existsSync(file) && statSync(file).isFile();
    // An address with no file is answered by the root's 404.html, where it has one.
    if (!found) {
      file = resolve(base, '404.html');
    }
    if (!existsSync(file)) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    response.writeHead(found ? 200 : 404, {
      'cache-control': 'no-store',
      'content-security-policy': POLICY,
      'content-type':
        TYPES[/** @type {keyof typeof TYPES} */ (extname(file))] ?? 'application/octet-stream',
      'x-content-type-options': 'nosniff',
    });
    createReadStream(file).pipe(response);
  });

  return new Promise((ready, failed) => {
    server.once('error', failed);
    server.listen(port, '127.0.0.1', () => {
      const address = server.address();
      const bound = typeof address === 'object' && address ? address.port : port;
      ready({
        url: `http://127.0.0.1:${bound}`,
        close: () =>
          new Promise((closed) => {
            server.close(() => closed());
          }),
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(
      'Usage: serve.js [port]\nServe this directory as it is on disk, under a strict policy.',
    );
  } else {
    const { url } = await serve(process.cwd(), Number(args[0] ?? 4173));
    console.log(url);
  }
}
