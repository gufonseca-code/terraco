#!/usr/bin/env node
/**
 * Local static preview server mirroring Cloudflare Workers static assets behavior:
 *   - Serves `apps/web-seo/dist/web-seo/browser/`
 *   - Clean URLs (`drop-trailing-slash`: `/lancamentos` -> `lancamentos/index.html`, `/lancamentos/` -> 301 `/lancamentos`)
 *   - `404-page` not-found handling (serves `404.html` with HTTP 404)
 *   - Applies rules from `_headers`
 *
 * Usage:
 *   node scripts/serve-static.mjs [--port 3100]
 */

import { createReadStream, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_BROWSER_DIR = path.join(ROOT_DIR, 'apps/web-seo/dist/web-seo/browser');

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.xml', 'application/xml; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
]);

function resolvePort() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if ((arg === '--port' || arg === '-p') && args[i + 1]) {
      return Number(args[i + 1]) || 4000;
    }
    if (arg.startsWith('--port=')) {
      return Number(arg.slice('--port='.length)) || 4000;
    }
  }
  return Number(process.env['PORT']) || 4000;
}

function parseHeadersFile(content) {
  const rules = [];
  let current = null;
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    if (/^\s+/.test(rawLine) && current) {
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0) {
        const key = trimmed.slice(0, colonIdx).trim();
        const value = trimmed.slice(colonIdx + 1).trim();
        current.headers.push([key, value]);
      }
    } else {
      current = { pattern: trimmed, headers: [] };
      rules.push(current);
    }
  }
  return rules;
}

function matchHeaderPattern(pattern, requestPath) {
  if (pattern === '/*') {
    return true;
  }
  if (pattern.startsWith('/*.')) {
    return requestPath.endsWith(pattern.slice(2));
  }
  if (pattern.endsWith('/*')) {
    return requestPath.startsWith(pattern.slice(0, -1));
  }
  return requestPath === pattern;
}

async function resolveStaticFile(pathname) {
  const decoded = decodeURIComponent(pathname);
  const safePath = path.posix.normalize(decoded);
  if (safePath.includes('..')) {
    return null;
  }

  const relative = safePath.replace(/^\/+/, '');
  const exactPath = path.join(DIST_BROWSER_DIR, relative);

  if (existsSync(exactPath)) {
    const s = await stat(exactPath);
    if (s.isFile()) {
      return { filePath: exactPath, servedPath: safePath };
    }
    if (s.isDirectory()) {
      const indexFile = path.join(exactPath, 'index.html');
      if (existsSync(indexFile)) {
        return { filePath: indexFile, servedPath: safePath };
      }
    }
  }

  return null;
}

async function main() {
  if (!existsSync(DIST_BROWSER_DIR)) {
    throw new Error(
      `Browser build directory not found at ${DIST_BROWSER_DIR}. Run "npm run build" first.`,
    );
  }

  const headersFile = path.join(DIST_BROWSER_DIR, '_headers');
  const headerRules = existsSync(headersFile)
    ? parseHeadersFile(await readFile(headersFile, 'utf8'))
    : [];

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;

      if (pathname.length > 1 && pathname.endsWith('/')) {
        res.writeHead(301, { Location: `${pathname.slice(0, -1)}${url.search}` });
        res.end();
        return;
      }

      const resolved = await resolveStaticFile(pathname);
      const isNotFound = resolved === null;
      const targetFile = isNotFound ? path.join(DIST_BROWSER_DIR, '404.html') : resolved.filePath;
      const headerMatchPath = isNotFound ? '/404.html' : pathname;

      if (!existsSync(targetFile)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(targetFile).toLowerCase();
      const responseHeaders = {
        'Content-Type': MIME_TYPES.get(ext) || 'application/octet-stream',
      };

      for (const rule of headerRules) {
        if (matchHeaderPattern(rule.pattern, headerMatchPath)) {
          for (const [key, value] of rule.headers) {
            responseHeaders[key] = value;
          }
        }
      }

      res.writeHead(isNotFound ? 404 : 200, responseHeaders);
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      createReadStream(targetFile).pipe(res);
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(error instanceof Error ? error.message : 'Internal Server Error');
    }
  });

  const port = resolvePort();
  server.listen(port, () => {
    console.log(`Static preview server listening on http://localhost:${port}`);
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
