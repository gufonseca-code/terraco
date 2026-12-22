#!/usr/bin/env node
/**
 * Validates Cloudflare Workers Static Assets rules (`_headers` and optional
 * `_redirects`) in the `assets.directory` configured by
 * `apps/web-seo/wrangler.jsonc`.
 *
 * `wrangler deploy --dry-run` validates `wrangler.jsonc` and `assets.directory`
 * existence offline, but does not parse `_headers` or `_redirects` rules during
 * a dry run. This script mirrors Cloudflare Workers Static Assets rule parsing
 * so malformed rules fail locally and in CI before merge.
 *
 * Usage:
 *   node scripts/verify-workers-assets.mjs
 *   npm run verify:workers
 */

import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const DEFAULT_WRANGLER_CONFIG_PATH = path.join(ROOT_DIR, 'apps/web-seo/wrangler.jsonc');

const MAX_LINE_LENGTH = 2000;
const MAX_HEADER_RULES = 100;
const MAX_STATIC_REDIRECT_RULES = 2000;
const MAX_DYNAMIC_REDIRECT_RULES = 100;
const PERMITTED_STATUS_CODES = new Set([200, 301, 302, 303, 307, 308]);

const LINE_IS_PROBABLY_A_PATH = /^([^\s]+:\/\/|^\/)/;
const SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const HTTPS_URL_REGEX = /^https:\/\/+(?<host>[^/]+)\/?(?<path>.*)/;
const HOST_WITH_PORT_REGEX = /.*:\d+$/;
const SPLAT_REGEX = /\*/;
const PLACEHOLDER_REGEX = /:([A-Za-z0-9_]+)/;

function extractPathname(rawPath = '/', includeSearch = false, includeHash = false) {
  const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const url = new URL(`//${normalized}`, 'relative://');
  return `${url.pathname}${includeSearch ? url.search : ''}${includeHash ? url.hash : ''}`;
}

function validateUrl(
  token,
  { onlyRelative = false, disallowPorts = false, includeSearch = false, includeHash = false } = {},
) {
  const httpsMatch = HTTPS_URL_REGEX.exec(token);
  if (httpsMatch?.groups?.host) {
    if (onlyRelative) {
      return [undefined, `Only relative URLs are allowed. Invalid absolute URL "${token}".`];
    }
    if (disallowPorts && HOST_WITH_PORT_REGEX.test(httpsMatch.groups.host)) {
      return [undefined, `Specifying ports is not supported. Invalid URL "${token}".`];
    }
    try {
      const pathname = extractPathname(httpsMatch.groups.path, includeSearch, includeHash);
      return [`https://${httpsMatch.groups.host}${pathname}`, undefined];
    } catch {
      return [undefined, `Error parsing URL segment "${token}".`];
    }
  }

  if (SCHEME_REGEX.test(token)) {
    return [
      undefined,
      onlyRelative
        ? `Only relative URLs starting with "/" are allowed. Invalid URL "${token}".`
        : `URLs must be relative (starting with "/") or use HTTPS ("https://"). Invalid URL "${token}".`,
    ];
  }

  if (token.startsWith('/')) {
    try {
      return [extractPathname(token, includeSearch, includeHash), undefined];
    } catch {
      return [undefined, `Error parsing URL segment "${token}".`];
    }
  }

  return [
    undefined,
    onlyRelative
      ? `URLs must begin with a forward-slash ("/"). Got "${token}".`
      : `URLs must be relative (starting with "/") or use HTTPS ("https://"). Got "${token}".`,
  ];
}

function validateNoMultipleWildcards(rulePath) {
  const wildcardCount = (rulePath.match(/\*/g) || []).length;
  if (wildcardCount > 1) {
    return `Path "${rulePath}" contains multiple "*" wildcards, which is not supported.`;
  }
  if (wildcardCount === 1 && rulePath.includes(':splat')) {
    return `Path "${rulePath}" cannot combine "*" wildcard with ":splat" placeholder.`;
  }
  return undefined;
}

export function validateHeadersContent(input, { maxRules = MAX_HEADER_RULES } = {}) {
  const lines = input.split(/\r?\n/);
  const rules = [];
  const invalid = [];
  let currentRule;
  let skipUntilNextPath = false;

  const finalizeCurrentRule = (lineNumber) => {
    if (!currentRule) {
      return;
    }
    if (Object.keys(currentRule.headers).length > 0 || currentRule.unsetHeaders.length > 0) {
      rules.push({
        path: currentRule.path,
        headers: currentRule.headers,
        unsetHeaders: currentRule.unsetHeaders,
      });
    } else {
      invalid.push({
        line: currentRule.line,
        lineNumber,
        message: 'No headers specified for path rule.',
      });
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const line = (lines[i] || '').trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }

    if (line.length > MAX_LINE_LENGTH) {
      invalid.push({
        line,
        lineNumber,
        message: `Line exceeds maximum allowed length of ${MAX_LINE_LENGTH} characters.`,
      });
      continue;
    }

    if (LINE_IS_PROBABLY_A_PATH.test(line)) {
      skipUntilNextPath = false;
      finalizeCurrentRule(currentRule?.lineNumber ?? lineNumber);
      currentRule = undefined;

      if (rules.length >= maxRules) {
        invalid.push({
          line,
          lineNumber,
          message: `Maximum number of header rules (${maxRules}) exceeded.`,
        });
        break;
      }

      const [validatedPath, pathError] = validateUrl(line, {
        onlyRelative: false,
        disallowPorts: true,
      });
      if (pathError) {
        invalid.push({ line, lineNumber, message: pathError });
        skipUntilNextPath = true;
        continue;
      }

      const wildcardError = validateNoMultipleWildcards(validatedPath);
      if (wildcardError) {
        invalid.push({ line, lineNumber, message: wildcardError });
        skipUntilNextPath = true;
        continue;
      }

      currentRule = {
        path: validatedPath,
        line,
        lineNumber,
        headers: {},
        unsetHeaders: [],
      };
      continue;
    }

    if (skipUntilNextPath) {
      continue;
    }

    if (!line.includes(':')) {
      if (!currentRule) {
        invalid.push({
          line,
          lineNumber,
          message: 'Expected a path beginning with "/" or "https://".',
        });
      } else if (line.startsWith('! ')) {
        const unsetName = line.slice(2).trim();
        if (unsetName.length === 0 || /\s/.test(unsetName)) {
          invalid.push({
            line,
            lineNumber,
            message: 'Invalid header detach syntax. Expected "! Header-Name".',
          });
        } else {
          currentRule.unsetHeaders.push(unsetName);
        }
      } else {
        invalid.push({
          line,
          lineNumber,
          message: 'Expected a colon-separated header pair (e.g. "Name: Value") or "! Name".',
        });
      }
      continue;
    }

    const colonIndex = line.indexOf(':');
    const name = line.slice(0, colonIndex).trim().toLowerCase();
    const value = line.slice(colonIndex + 1).trim();

    if (name.length === 0) {
      invalid.push({ line, lineNumber, message: 'No header name specified.' });
      continue;
    }
    if (/\s/.test(name)) {
      invalid.push({ line, lineNumber, message: 'Header name cannot include whitespace.' });
      continue;
    }
    if (value.length === 0) {
      invalid.push({ line, lineNumber, message: 'No header value specified.' });
      continue;
    }
    if (!currentRule) {
      invalid.push({
        line,
        lineNumber,
        message: `Path should come before header (${name}: ${value}).`,
      });
      continue;
    }

    const existing = currentRule.headers[name];
    currentRule.headers[name] = existing ? `${existing}, ${value}` : value;
  }

  finalizeCurrentRule(currentRule?.lineNumber ?? lines.length);
  return { rules, invalid };
}

export function validateRedirectsContent(
  input,
  {
    htmlHandling = undefined,
    maxStaticRules = MAX_STATIC_REDIRECT_RULES,
    maxDynamicRules = MAX_DYNAMIC_REDIRECT_RULES,
  } = {},
) {
  const lines = input.split(/\r?\n/);
  const rules = [];
  const invalid = [];
  const seenPaths = new Set();
  let staticRules = 0;
  let dynamicRules = 0;
  let canCreateStaticRule = true;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const line = (lines[i] || '').trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }

    if (line.length > MAX_LINE_LENGTH) {
      invalid.push({
        line,
        lineNumber,
        message: `Line exceeds maximum allowed length of ${MAX_LINE_LENGTH} characters.`,
      });
      continue;
    }

    const tokens = line.replace(/\s+#.*$/, '').split(/\s+/);
    if (tokens.length < 2 || tokens.length > 3) {
      invalid.push({
        line,
        lineNumber,
        message: `Expected 2 or 3 whitespace-separated tokens. Got ${tokens.length}.`,
      });
      continue;
    }

    const [rawFrom, rawTo, rawStatus = '302'] = tokens;
    const [from, fromError] = validateUrl(rawFrom, {
      onlyRelative: true,
      disallowPorts: true,
    });
    if (fromError) {
      invalid.push({ line, lineNumber, message: fromError });
      continue;
    }

    const wildcardError = validateNoMultipleWildcards(from);
    if (wildcardError) {
      invalid.push({ line, lineNumber, message: wildcardError });
      continue;
    }

    if (canCreateStaticRule && !SPLAT_REGEX.test(from) && !PLACEHOLDER_REGEX.test(from)) {
      staticRules += 1;
      if (staticRules > maxStaticRules) {
        invalid.push({
          line,
          lineNumber,
          message: `Maximum number of static redirect rules (${maxStaticRules}) exceeded.`,
        });
        continue;
      }
    } else {
      dynamicRules += 1;
      canCreateStaticRule = false;
      if (dynamicRules > maxDynamicRules) {
        invalid.push({
          line,
          lineNumber,
          message: `Maximum number of dynamic redirect rules (${maxDynamicRules}) exceeded.`,
        });
        break;
      }
    }

    const [to, toError] = validateUrl(rawTo, {
      onlyRelative: false,
      disallowPorts: false,
      includeSearch: true,
      includeHash: true,
    });
    if (toError) {
      invalid.push({ line, lineNumber, message: toError });
      continue;
    }

    const status = Number(rawStatus);
    if (!Number.isInteger(status) || !PERMITTED_STATUS_CODES.has(status)) {
      invalid.push({
        line,
        lineNumber,
        message: `Valid status codes are 200, 301, 302 (default), 303, 307, or 308. Got "${rawStatus}".`,
      });
      continue;
    }

    const toIsExternal = HTTPS_URL_REGEX.test(to);
    const hasWildcardToIndex = from.endsWith('/*') && /\/index(\.html)?$/.test(to);
    const hasRootToIndex = from.endsWith('/') && /\/index(\.html)?$/.test(to);
    if (!toIsExternal && (hasWildcardToIndex || (hasRootToIndex && htmlHandling !== 'none'))) {
      invalid.push({
        line,
        lineNumber,
        message: 'Infinite redirect loop detected for index/root rule.',
      });
      continue;
    }

    if (seenPaths.has(from)) {
      invalid.push({
        line,
        lineNumber,
        message: `Duplicate redirect rule for path "${from}".`,
      });
      continue;
    }
    seenPaths.add(from);

    if (status === 200 && toIsExternal) {
      invalid.push({
        line,
        lineNumber,
        message: `Proxy (200) redirects can only point to relative paths. Got "${to}".`,
      });
      continue;
    }

    rules.push({ from, to, status, lineNumber });
  }

  return { rules, invalid };
}

async function readOptionalFile(filePath) {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

export async function loadWranglerConfig(configPath = DEFAULT_WRANGLER_CONFIG_PATH) {
  const source = await readFile(configPath, 'utf8');
  const parsed = ts.parseConfigFileTextToJson(configPath, source);
  if (parsed.error) {
    const message = ts.flattenDiagnosticMessageText(parsed.error.messageText, '\n');
    throw new Error(`Failed to parse ${configPath}: ${message}`);
  }
  if (!parsed.config || typeof parsed.config !== 'object') {
    throw new Error(`Invalid Wrangler config in ${configPath}: expected a JSON object.`);
  }
  return parsed.config;
}

export async function verifyWorkersAssets(configPath = DEFAULT_WRANGLER_CONFIG_PATH) {
  const config = await loadWranglerConfig(configPath);
  const assetsDirSetting = config?.assets?.directory;
  if (typeof assetsDirSetting !== 'string' || assetsDirSetting.trim().length === 0) {
    throw new Error(`Missing "assets.directory" in ${configPath}.`);
  }

  const assetsDir = path.resolve(path.dirname(configPath), assetsDirSetting);
  let dirStat;
  try {
    dirStat = await stat(assetsDir);
  } catch {
    throw new Error(`Configured assets.directory does not exist: ${assetsDir}`);
  }
  if (!dirStat.isDirectory()) {
    throw new Error(`Configured assets.directory is not a directory: ${assetsDir}`);
  }

  const errors = [];
  let headerRuleCount = 0;
  let redirectRuleCount = 0;

  const headersPath = path.join(assetsDir, '_headers');
  const headersContent = await readOptionalFile(headersPath);
  if (headersContent !== null) {
    const result = validateHeadersContent(headersContent);
    headerRuleCount = result.rules.length;
    for (const issue of result.invalid) {
      errors.push(`${headersPath}:${issue.lineNumber ?? '?'} — ${issue.message}`);
    }
  }

  const redirectsPath = path.join(assetsDir, '_redirects');
  const redirectsContent = await readOptionalFile(redirectsPath);
  if (redirectsContent !== null) {
    const result = validateRedirectsContent(redirectsContent, {
      htmlHandling: config?.assets?.html_handling,
    });
    redirectRuleCount = result.rules.length;
    for (const issue of result.invalid) {
      errors.push(`${redirectsPath}:${issue.lineNumber ?? '?'} — ${issue.message}`);
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Cloudflare Workers static asset validation failed with ${errors.length} error(s):\n` +
        errors.map((err) => `  - ${err}`).join('\n'),
    );
  }

  return { assetsDir, headerRuleCount, redirectRuleCount };
}

async function main() {
  const configPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_WRANGLER_CONFIG_PATH;
  const { assetsDir, headerRuleCount, redirectRuleCount } = await verifyWorkersAssets(configPath);
  console.log(
    `Verified Cloudflare Workers static asset rules in ${path.relative(ROOT_DIR, assetsDir) || assetsDir} ` +
      `(${headerRuleCount} _headers rules, ${redirectRuleCount} _redirects rules).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
