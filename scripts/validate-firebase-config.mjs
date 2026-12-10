#!/usr/bin/env node
/**
 * Validates JSON syntax and structural invariants for Firebase configuration:
 *   - firestore.indexes.json
 *   - firebase.json
 *   - .firebaserc
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT_DIR } from './lib/script-utils.mjs';

const __filename = fileURLToPath(import.meta.url);

const VALID_QUERY_SCOPES = new Set(['COLLECTION', 'COLLECTION_GROUP']);
const VALID_FIELD_ORDERS = new Set(['ASCENDING', 'DESCENDING']);
const VALID_ARRAY_CONFIGS = new Set(['CONTAINS']);
const REQUIRED_SECURITY_HEADERS = [
  'Content-Security-Policy',
  'X-Frame-Options',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Strict-Transport-Security',
];

async function readJsonFile(relativePath, errors) {
  const fullPath = path.join(ROOT_DIR, relativePath);
  if (!existsSync(fullPath)) {
    errors.push(`${relativePath}: file does not exist`);
    return null;
  }
  try {
    const raw = await readFile(fullPath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    errors.push(
      `${relativePath}: invalid JSON (${err instanceof Error ? err.message : String(err)})`,
    );
    return null;
  }
}

function validateFirestoreIndexes(indexesConfig, errors) {
  if (!indexesConfig || typeof indexesConfig !== 'object' || Array.isArray(indexesConfig)) {
    errors.push('firestore.indexes.json: root must be a JSON object');
    return;
  }

  if (!Array.isArray(indexesConfig.indexes)) {
    errors.push('firestore.indexes.json: "indexes" must be an array');
  } else {
    const seenCollectionGroups = new Set();

    indexesConfig.indexes.forEach((index, i) => {
      const prefix = `firestore.indexes.json: indexes[${i}]`;
      if (!index || typeof index !== 'object' || Array.isArray(index)) {
        errors.push(`${prefix} must be an object`);
        return;
      }
      if (typeof index.collectionGroup !== 'string' || index.collectionGroup.trim() === '') {
        errors.push(`${prefix}.collectionGroup must be a non-empty string`);
      } else {
        seenCollectionGroups.add(index.collectionGroup);
      }
      if (!VALID_QUERY_SCOPES.has(index.queryScope)) {
        errors.push(`${prefix}.queryScope must be one of ${[...VALID_QUERY_SCOPES].join(', ')}`);
      }
      if (!Array.isArray(index.fields) || index.fields.length < 2) {
        errors.push(`${prefix}.fields must be an array with at least 2 fields`);
        return;
      }
      index.fields.forEach((field, j) => {
        const fieldPrefix = `${prefix}.fields[${j}]`;
        if (!field || typeof field !== 'object' || Array.isArray(field)) {
          errors.push(`${fieldPrefix} must be an object`);
          return;
        }
        if (typeof field.fieldPath !== 'string' || field.fieldPath.trim() === '') {
          errors.push(`${fieldPrefix}.fieldPath must be a non-empty string`);
        }
        const hasOrder = field.order !== undefined;
        const hasArrayConfig = field.arrayConfig !== undefined;
        if (!hasOrder && !hasArrayConfig) {
          errors.push(`${fieldPrefix} must define "order" or "arrayConfig"`);
        }
        if (hasOrder && !VALID_FIELD_ORDERS.has(field.order)) {
          errors.push(`${fieldPrefix}.order must be one of ${[...VALID_FIELD_ORDERS].join(', ')}`);
        }
        if (hasArrayConfig && !VALID_ARRAY_CONFIGS.has(field.arrayConfig)) {
          errors.push(
            `${fieldPrefix}.arrayConfig must be one of ${[...VALID_ARRAY_CONFIGS].join(', ')}`,
          );
        }
      });
    });

    for (const requiredCollection of ['launches', 'bairros']) {
      if (!seenCollectionGroups.has(requiredCollection)) {
        errors.push(`firestore.indexes.json: missing composite index for "${requiredCollection}"`);
      }
    }
  }

  if (indexesConfig.fieldOverrides !== undefined && !Array.isArray(indexesConfig.fieldOverrides)) {
    errors.push('firestore.indexes.json: "fieldOverrides" must be an array when present');
  }
}

function validateFirebaseJson(config, errors) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    errors.push('firebase.json: root must be a JSON object');
    return;
  }

  // Firestore rules and indexes references
  const firestore = config.firestore;
  if (!firestore || typeof firestore !== 'object') {
    errors.push('firebase.json: missing "firestore" section');
  } else {
    for (const key of ['rules', 'indexes']) {
      if (typeof firestore[key] !== 'string' || firestore[key].trim() === '') {
        errors.push(`firebase.json: firestore.${key} must be a non-empty file path`);
      } else if (!existsSync(path.join(ROOT_DIR, firestore[key]))) {
        errors.push(`firebase.json: firestore.${key} points to missing file "${firestore[key]}"`);
      }
    }
  }

  // Storage rules reference
  const storage = config.storage;
  if (!storage || typeof storage !== 'object') {
    errors.push('firebase.json: missing "storage" section');
  } else if (typeof storage.rules !== 'string' || storage.rules.trim() === '') {
    errors.push('firebase.json: storage.rules must be a non-empty file path');
  } else if (!existsSync(path.join(ROOT_DIR, storage.rules))) {
    errors.push(`firebase.json: storage.rules points to missing file "${storage.rules}"`);
  }

  // Hosting target web-seo and security headers
  const hostingList = Array.isArray(config.hosting)
    ? config.hosting
    : config.hosting
      ? [config.hosting]
      : [];
  const webSeoHosting = hostingList.find((entry) => entry && entry.target === 'web-seo');
  if (!webSeoHosting) {
    errors.push('firebase.json: missing hosting target "web-seo"');
  } else {
    if (typeof webSeoHosting.public !== 'string' || webSeoHosting.public.trim() === '') {
      errors.push('firebase.json: hosting target "web-seo" must define a non-empty "public" path');
    }
    if (!Array.isArray(webSeoHosting.headers) || webSeoHosting.headers.length === 0) {
      errors.push('firebase.json: hosting target "web-seo" must define "headers"');
    } else {
      const declaredHeaders = new Set();
      for (const rule of webSeoHosting.headers) {
        if (!rule || typeof rule.source !== 'string' || !Array.isArray(rule.headers)) {
          errors.push('firebase.json: each hosting header entry must have "source" and "headers"');
          continue;
        }
        for (const h of rule.headers) {
          if (typeof h?.key !== 'string' || typeof h?.value !== 'string') {
            errors.push('firebase.json: each header must have string "key" and "value"');
            continue;
          }
          declaredHeaders.add(h.key);
        }
      }
      for (const requiredHeader of REQUIRED_SECURITY_HEADERS) {
        if (!declaredHeaders.has(requiredHeader)) {
          errors.push(
            `firebase.json: hosting target "web-seo" is missing required security header "${requiredHeader}"`,
          );
        }
      }
    }
  }

  // Emulators configuration
  const emulators = config.emulators;
  if (!emulators || typeof emulators !== 'object') {
    errors.push('firebase.json: missing "emulators" section');
  } else {
    for (const service of ['firestore', 'storage']) {
      const port = emulators[service]?.port;
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        errors.push(`firebase.json: emulators.${service}.port must be a valid TCP port`);
      }
    }
  }
}

function validateFirebaserc(rc, errors) {
  if (!rc || typeof rc !== 'object' || Array.isArray(rc)) {
    errors.push('.firebaserc: root must be a JSON object');
    return;
  }
  if (rc.projects?.default !== 'terraco-a5ff7') {
    errors.push('.firebaserc: projects.default must be "terraco-a5ff7"');
  }
  const webSeoTargets = rc.targets?.['terraco-a5ff7']?.hosting?.['web-seo'];
  if (!Array.isArray(webSeoTargets) || webSeoTargets.length === 0) {
    errors.push('.firebaserc: missing hosting target mapping for "terraco-a5ff7" -> "web-seo"');
  }
}

export async function validateFirebaseConfig() {
  const errors = [];
  const [indexesConfig, firebaseConfig, firebaserc] = await Promise.all([
    readJsonFile('firestore.indexes.json', errors),
    readJsonFile('firebase.json', errors),
    readJsonFile('.firebaserc', errors),
  ]);

  if (indexesConfig !== null) {
    validateFirestoreIndexes(indexesConfig, errors);
  }
  if (firebaseConfig !== null) {
    validateFirebaseJson(firebaseConfig, errors);
  }
  if (firebaserc !== null) {
    validateFirebaserc(firebaserc, errors);
  }

  return { errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  validateFirebaseConfig()
    .then(({ errors }) => {
      if (errors.length > 0) {
        console.error(`\nFirebase config validation FAILED with ${errors.length} error(s):`);
        for (const err of errors) {
          console.error(`  - ${err}`);
        }
        process.exit(1);
      }
      console.log(
        'Firebase config validation PASSED (firestore.indexes.json, firebase.json, .firebaserc).',
      );
    })
    .catch((err) => {
      console.error('Firebase config validation crashed:', err);
      process.exit(1);
    });
}
