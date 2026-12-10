import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs as nodeParseArgs } from 'node:util';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '../..');

const BASE64_DATA_URI_RE = /^data:[^;]+;base64,/i;

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Thin wrapper around Node's built-in `node:util` `parseArgs`.
 */
export function parseCliArgs(argv, options) {
  const { values } = nodeParseArgs({
    args: argv,
    options,
    strict: false,
    allowPositionals: true,
  });
  return values;
}

/**
 * Recursively walks `dir` and returns matching file paths.
 * When `ignoreMissing` is `true`, missing directories return `[]` instead of throwing.
 */
export async function walkFiles(dir, { filter, ignoreMissing = false } = {}) {
  if (ignoreMissing && !existsSync(dir)) {
    return [];
  }
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(fullPath, { filter, ignoreMissing })));
    } else if (entry.isFile() && (!filter || filter(fullPath, entry))) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Recursively verifies that `value` contains no binary (`Buffer` / `Uint8Array`)
 * or base64 data URI payloads.
 *
 * - Error-collection mode: pass `errors: []` to accumulate all violations.
 * - Fail-fast throw mode: omit `errors` to throw on the first violation.
 */
export function assertNoBinaryOrBase64(value, fieldPath, options = {}) {
  const {
    errors = null,
    formatBinaryError = Array.isArray(errors)
      ? (p) => `${p}: binary payload is forbidden`
      : (p) => `Binary payload forbidden at "${p}"`,
    formatBase64Error = Array.isArray(errors)
      ? (p) => `${p}: base64 data URI is forbidden`
      : (p) => `Base64 data URI forbidden at "${p}"`,
  } = options;

  const report = (message) => {
    if (Array.isArray(errors)) {
      errors.push(message);
    } else {
      throw new Error(message);
    }
  };

  const visit = (current, currentPath) => {
    if (current === null || current === undefined) return;
    if (Buffer.isBuffer(current) || current instanceof Uint8Array) {
      report(formatBinaryError(currentPath));
      return;
    }
    if (typeof current === 'string') {
      if (BASE64_DATA_URI_RE.test(current.trim())) {
        report(formatBase64Error(currentPath));
      }
      return;
    }
    if (Array.isArray(current)) {
      current.forEach((item, idx) => visit(item, `${currentPath}[${idx}]`));
      return;
    }
    if (typeof current === 'object') {
      for (const [key, val] of Object.entries(current)) {
        visit(val, `${currentPath}.${key}`);
      }
    }
  };

  visit(value, fieldPath);
}

/**
 * Builds a `Map<string, object>` indexing media-manifest records by their local path.
 */
export function buildManifestLocalPathIndex(
  manifest,
  { includeSite = true, requirePublicUrl = false, fallbackFromStoragePath = false } = {},
) {
  const index = new Map();
  const hasRequiredPublicUrl = (rec) => !requirePublicUrl || isNonEmptyString(rec?.publicUrl);

  if (manifest?.launches && typeof manifest.launches === 'object') {
    for (const [slug, entry] of Object.entries(manifest.launches)) {
      const records = [
        entry?.cover,
        ...(Array.isArray(entry?.gallery) ? entry.gallery : []),
        ...(Array.isArray(entry?.plantas) ? entry.plantas : []),
      ].filter(Boolean);

      for (const rec of records) {
        if (!hasRequiredPublicUrl(rec)) {
          continue;
        }
        if (isNonEmptyString(rec.localPath)) {
          index.set(rec.localPath, rec);
        } else if (fallbackFromStoragePath && isNonEmptyString(rec.storagePath)) {
          const filename = path.posix.basename(rec.storagePath);
          index.set(`/images/lancamentos/${slug}/${filename}`, rec);
        }
      }
    }
  }

  if (includeSite && manifest?.site && typeof manifest.site === 'object') {
    for (const rec of Object.values(manifest.site)) {
      if (isNonEmptyString(rec?.localPath) && hasRequiredPublicUrl(rec)) {
        index.set(rec.localPath, rec);
      }
    }
  }

  if (manifest?.og && typeof manifest.og === 'object') {
    const ogRecords = [
      manifest.og.default,
      ...Object.values(manifest.og.launches ?? {}),
      ...Object.values(manifest.og.bairros ?? {}),
    ].filter(Boolean);

    for (const rec of ogRecords) {
      if (isNonEmptyString(rec.localPath) && hasRequiredPublicUrl(rec)) {
        index.set(rec.localPath, rec);
      }
    }
  }

  return index;
}
