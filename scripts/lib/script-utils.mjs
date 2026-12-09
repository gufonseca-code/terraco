import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs as nodeParseArgs } from 'node:util';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '../..');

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
 * Resolves the Firebase project ID from an explicit value or `.firebaserc`.
 */
export async function resolveProjectId(explicitProjectId) {
  if (explicitProjectId) {
    return explicitProjectId;
  }
  const firebasercPath = path.join(ROOT_DIR, '.firebaserc');
  if (existsSync(firebasercPath)) {
    const rc = JSON.parse(await readFile(firebasercPath, 'utf8'));
    if (rc?.projects?.default) {
      return rc.projects.default;
    }
  }
  throw new Error(
    'Could not resolve Firebase projectId. Pass --project or set FIREBASE_PROJECT_ID.',
  );
}

/**
 * Sets a default emulator host environment variable when `--emulator` is enabled
 * and the variable is not already configured.
 */
export function ensureEmulatorHost(envVarName, defaultHost, enabled) {
  if (enabled && !process.env[envVarName]) {
    process.env[envVarName] = defaultHost;
  }
  return process.env[envVarName] || '';
}

/**
 * Initializes the default Firebase Admin app once, using ADC unless running
 * against a local Firebase emulator.
 */
export function ensureFirebaseApp({ projectId, storageBucket, useEmulator = false }) {
  if (getApps().length === 0) {
    initializeApp({
      projectId,
      ...(storageBucket ? { storageBucket } : {}),
      ...(useEmulator ? {} : { credential: applicationDefault() }),
    });
  }
}
