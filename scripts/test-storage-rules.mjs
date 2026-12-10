import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { getStorage } from 'firebase-admin/storage';
import { ensureEmulatorHost, ensureFirebaseApp, resolveProjectId } from './lib/script-utils.mjs';

const TEST_SLUG = '__rules-test-launch';

const PUBLIC_TARGETS = [
  {
    label: 'launches/{slug}/images/{fileName}',
    objectPath: `launches/${TEST_SLUG}/images/cover.webp`,
    prefix: `launches/${TEST_SLUG}/images/`,
    contentType: 'image/webp',
    payload: 'webp-test-fixture',
  },
  {
    label: 'launches/{slug}/docs/{fileName}',
    objectPath: `launches/${TEST_SLUG}/docs/book.pdf`,
    prefix: `launches/${TEST_SLUG}/docs/`,
    contentType: 'application/pdf',
    payload: '%PDF-1.4 test fixture',
  },
  {
    label: 'site/images/{fileName}',
    objectPath: 'site/images/__rules-test-hero.webp',
    prefix: 'site/images/',
    contentType: 'image/webp',
    payload: 'site-webp-test-fixture',
  },
];

const PRIVATE_TARGET = {
  label: 'unmatched catch-all path',
  objectPath: 'private/__rules-test-secret.txt',
  prefix: 'private/',
  contentType: 'text/plain',
  payload: 'private-test-fixture',
};

const ALL_TARGETS = [...PUBLIC_TARGETS, PRIVATE_TARGET];

const emulatorHost = ensureEmulatorHost(
  'FIREBASE_STORAGE_EMULATOR_HOST',
  '127.0.0.1:9199',
  true,
).replace(/^https?:\/\//, '');
const projectId = await resolveProjectId(
  process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '',
);
const bucketName = process.env.FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`;

ensureFirebaseApp({ projectId, storageBucket: bucketName, useEmulator: true });
const adminBucket = getStorage().bucket(bucketName);

const baseObjectsUrl = `http://${emulatorHost}/v0/b/${encodeURIComponent(bucketName)}/o`;

function objectUrl(objectPath, query = '') {
  return `${baseObjectsUrl}/${encodeURIComponent(objectPath)}${query}`;
}

async function requestText(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.text();
  return { status: response.status, body };
}

function assertForbidden({ status, body }, context) {
  assert.equal(status, 403, `${context}: expected HTTP 403, got ${status} (${body})`);
}

describe('Firebase Storage security rules (direct get only, no prefix listing)', () => {
  before(async () => {
    await Promise.all(
      ALL_TARGETS.map(({ objectPath, contentType, payload }) =>
        adminBucket.file(objectPath).save(Buffer.from(payload, 'utf8'), {
          contentType,
          resumable: false,
        }),
      ),
    );
  });

  after(async () => {
    await Promise.all(
      ALL_TARGETS.map(({ objectPath }) =>
        adminBucket.file(objectPath).delete({ ignoreNotFound: true }),
      ),
    );
  });

  for (const target of PUBLIC_TARGETS) {
    it(`allows unauthenticated direct GET (?alt=media) on ${target.label}`, async () => {
      const res = await requestText(objectUrl(target.objectPath, '?alt=media'));
      assert.equal(
        res.status,
        200,
        `GET ${target.objectPath}: expected HTTP 200, got ${res.status} (${res.body})`,
      );
      assert.equal(res.body, target.payload);
    });

    it(`denies unauthenticated prefix list on ${target.label}`, async () => {
      const res = await requestText(
        `${baseObjectsUrl}?prefix=${encodeURIComponent(target.prefix)}`,
      );
      assertForbidden(res, `LIST ${target.prefix}`);
    });

    it(`denies unauthenticated write on ${target.label}`, async () => {
      const res = await requestText(
        `${baseObjectsUrl}?name=${encodeURIComponent(target.objectPath)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': target.contentType },
          body: 'unauthorized-upload',
        },
      );
      assertForbidden(res, `POST ${target.objectPath}`);
    });
  }

  it('denies unauthenticated root bucket listing', async () => {
    const res = await requestText(baseObjectsUrl);
    assertForbidden(res, 'LIST /');
  });

  it(`denies unauthenticated direct GET (?alt=media) on ${PRIVATE_TARGET.label}`, async () => {
    const res = await requestText(objectUrl(PRIVATE_TARGET.objectPath, '?alt=media'));
    assertForbidden(res, `GET ${PRIVATE_TARGET.objectPath}`);
  });

  it(`denies unauthenticated prefix list on ${PRIVATE_TARGET.label}`, async () => {
    const res = await requestText(
      `${baseObjectsUrl}?prefix=${encodeURIComponent(PRIVATE_TARGET.prefix)}`,
    );
    assertForbidden(res, `LIST ${PRIVATE_TARGET.prefix}`);
  });

  it(`denies unauthenticated write on ${PRIVATE_TARGET.label}`, async () => {
    const res = await requestText(
      `${baseObjectsUrl}?name=${encodeURIComponent(PRIVATE_TARGET.objectPath)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': PRIVATE_TARGET.contentType },
        body: 'unauthorized-private-upload',
      },
    );
    assertForbidden(res, `POST ${PRIVATE_TARGET.objectPath}`);
  });
});
