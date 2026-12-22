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

export function parseHeadersFile(content) {
  const rules = [];
  let current = null;
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    if (/^\s+/.test(rawLine) && current) {
      if (trimmed.startsWith('!')) {
        const key = trimmed.slice(1).trim();
        if (key) {
          current.directives.push({ type: 'detach', key });
        }
      } else {
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx > 0) {
          const key = trimmed.slice(0, colonIdx).trim();
          const value = trimmed.slice(colonIdx + 1).trim();
          current.directives.push({ type: 'add', key, value });
        }
      }
    } else {
      current = { pattern: trimmed, directives: [] };
      rules.push(current);
    }
  }
  return rules;
}

function compareUtf8Bytes(a, b) {
  return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export function resolveHeadersForPath(headerRules, requestPath, defaultContentType) {
  const matchingRules = headerRules
    .filter((rule) => matchHeaderPattern(rule.pattern, requestPath))
    .sort((a, b) => compareUtf8Bytes(a.pattern, b.pattern));

  const applied = new Map();
  let contentTypeDetached = false;

  for (const rule of matchingRules) {
    for (const directive of rule.directives) {
      const normalizedKey = directive.key.toLowerCase();
      if (directive.type === 'detach') {
        applied.delete(normalizedKey);
        if (normalizedKey === 'content-type') {
          contentTypeDetached = true;
        }
      } else {
        const existing = applied.get(normalizedKey);
        if (existing) {
          existing.value = `${existing.value}, ${directive.value}`;
        } else {
          applied.set(normalizedKey, { key: directive.key, value: directive.value });
        }
      }
    }
  }

  const responseHeaders = {};
  if (defaultContentType && !applied.has('content-type') && !contentTypeDetached) {
    responseHeaders['Content-Type'] = defaultContentType;
  }
  for (const { key, value } of applied.values()) {
    responseHeaders[key] = value;
  }
  return responseHeaders;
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

const BASE_ORIGIN = 'http://localhost';

export function isSafeRedirectLocation(location) {
  if (typeof location !== 'string' || !/^\/(?![/\\])/.test(location) || /[\r\n]/.test(location)) {
    return false;
  }

  try {
    return new URL(location, BASE_ORIGIN).origin === BASE_ORIGIN;
  } catch {
    return false;
  }
}

export function parseRequestTarget(rawUrl) {
  const input = rawUrl || '/';

  // Collapse slash-only path prefixes (e.g. "//", "///", "//?a=1") to "/" so they serve index.html
  // without redirecting or throwing on protocol-relative empty host URLs.
  const normalizedInput = /^\/+(?:[?#]|$)/.test(input) ? input.replace(/^\/+/, '/') : input;

  // Reject non-origin-form targets and protocol-relative / backslash-prefixed paths.
  if (!normalizedInput.startsWith('/') || /^\/[/\\]/.test(normalizedInput)) {
    return null;
  }

  let url;
  try {
    url = new URL(normalizedInput, BASE_ORIGIN);
  } catch {
    return null;
  }

  if (url.origin !== BASE_ORIGIN) {
    return null;
  }

  const pathname = url.pathname.replace(/^\/+/, '/');
  return { pathname, search: url.search };
}

async function resolveStaticFile(pathname, distDir = DIST_BROWSER_DIR) {
  const decoded = decodeURIComponent(pathname);
  const safePath = path.posix.normalize(decoded);
  if (safePath.includes('..')) {
    return null;
  }

  const relative = safePath.replace(/^\/+/, '');
  const exactPath = path.join(distDir, relative);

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

export async function createStaticServer({ distDir = DIST_BROWSER_DIR } = {}) {
  if (!existsSync(distDir)) {
    throw new Error(`Browser build directory not found at ${distDir}. Run "npm run build" first.`);
  }

  const headersFile = path.join(distDir, '_headers');
  const headerRules = existsSync(headersFile)
    ? parseHeadersFile(await readFile(headersFile, 'utf8'))
    : [];

  return http.createServer(async (req, res) => {
    try {
      const parsed = parseRequestTarget(req.url);
      if (!parsed) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad Request');
        return;
      }

      const { pathname, search } = parsed;

      if (pathname.length > 1 && pathname.endsWith('/')) {
        const targetPath = pathname.replace(/\/+$/, '') || '/';
        const location = `${targetPath}${search}`;
        if (!isSafeRedirectLocation(location)) {
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Bad Request');
          return;
        }
        res.writeHead(301, { Location: location });
        res.end();
        return;
      }

      const resolved = await resolveStaticFile(pathname, distDir);
      const isNotFound = resolved === null;
      const targetFile = isNotFound ? path.join(distDir, '404.html') : resolved.filePath;
      const headerMatchPath = isNotFound ? '/404.html' : pathname;

      if (!existsSync(targetFile)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(targetFile).toLowerCase();
      const defaultContentType = MIME_TYPES.get(ext) || 'application/octet-stream';
      const responseHeaders = resolveHeadersForPath(
        headerRules,
        headerMatchPath,
        defaultContentType,
      );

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
}

async function main() {
  const server = await createStaticServer();
  const port = resolvePort();
  server.listen(port, () => {
    console.log(`Static preview server listening on http://localhost:${port}`);
  });
}

const isDirectExecution =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
