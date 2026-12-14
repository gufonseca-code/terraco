import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';

const RAW_EMULATOR_HOST = process.env.FIREBASE_STORAGE_EMULATOR_HOST || '127.0.0.1:9199';
const EMULATOR_HOST = RAW_EMULATOR_HOST.replace(/^https?:\/\//, '');
const EMULATOR_ORIGIN = `http://${EMULATOR_HOST}`;
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || 'terraco-a5ff7';
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET || `${PROJECT_ID}.firebasestorage.app`;

process.env.FIREBASE_STORAGE_EMULATOR_HOST = EMULATOR_HOST;

const PUBLIC_FILES = [
  {
    label: 'launch image (/launches/{slug}/images/{fileName})',
    path: 'launches/prime-view/images/prime-view.webp',
    prefix: 'launches/prime-view/images/',
    contentType: 'image/webp',
    body: 'webp-image-bytes',
  },
  {
    label: 'launch document (/launches/{slug}/docs/{fileName})',
    path: 'launches/prime-view/docs/prime-view-book.pdf',
    prefix: 'launches/prime-view/docs/',
    contentType: 'application/pdf',
    body: 'pdf-document-bytes',
  },
  {
    label: 'site image (/site/images/{fileName})',
    path: 'site/images/hero.webp',
    prefix: 'site/images/',
    contentType: 'image/webp',
    body: 'site-image-bytes',
  },
];

const PRIVATE_FILE = {
  path: 'private/secret.txt',
  prefix: 'private/',
  contentType: 'text/plain',
  body: 'top-secret-bytes',
};

function objectUrl(objectPath, query = '') {
  const encodedPath = encodeURIComponent(objectPath);
  return `${EMULATOR_ORIGIN}/v0/b/${encodeURIComponent(BUCKET)}/o/${encodedPath}${query}`;
}

function listUrl(prefix) {
  const params = new URLSearchParams();
  if (prefix) {
    params.set('prefix', prefix);
    params.set('delimiter', '/');
  }
  const qs = params.toString();
  return `${EMULATOR_ORIGIN}/v0/b/${encodeURIComponent(BUCKET)}/o${qs ? `?${qs}` : ''}`;
}

function uploadUrl(objectPath) {
  const params = new URLSearchParams({
    uploadType: 'media',
    name: objectPath,
  });
  return `${EMULATOR_ORIGIN}/v0/b/${encodeURIComponent(BUCKET)}/o?${params.toString()}`;
}

describe('Firebase Storage security rules', () => {
  before(async () => {
    if (getApps().length === 0) {
      initializeApp({
        projectId: PROJECT_ID,
        storageBucket: BUCKET,
      });
    }

    const storageBucket = getStorage().bucket(BUCKET);
    for (const file of [...PUBLIC_FILES, PRIVATE_FILE]) {
      await storageBucket.file(file.path).save(Buffer.from(file.body, 'utf8'), {
        contentType: file.contentType,
        resumable: false,
      });
    }
  });

  describe('unauthenticated direct reads (get)', () => {
    for (const file of PUBLIC_FILES) {
      it(`allows direct ?alt=media download for ${file.label}`, async () => {
        const response = await fetch(objectUrl(file.path, '?alt=media'));
        assert.equal(
          response.status,
          200,
          `Expected 200 for GET ${file.path}?alt=media, got ${response.status}`,
        );
        const text = await response.text();
        assert.equal(text, file.body);
      });

      it(`allows object metadata get for ${file.label}`, async () => {
        const response = await fetch(objectUrl(file.path));
        assert.equal(
          response.status,
          200,
          `Expected 200 for metadata GET ${file.path}, got ${response.status}`,
        );
      });
    }

    it('denies get on unmatched paths', async () => {
      const response = await fetch(objectUrl(PRIVATE_FILE.path, '?alt=media'));
      assert.equal(
        response.status,
        403,
        `Expected 403 for GET ${PRIVATE_FILE.path}?alt=media, got ${response.status}`,
      );
    });
  });

  describe('unauthenticated prefix listing (list)', () => {
    for (const file of PUBLIC_FILES) {
      it(`denies list on ${file.prefix}`, async () => {
        const response = await fetch(listUrl(file.prefix));
        assert.equal(
          response.status,
          403,
          `Expected 403 for LIST prefix=${file.prefix}, got ${response.status}`,
        );
      });
    }

    it('denies list on bucket root', async () => {
      const response = await fetch(listUrl(''));
      assert.equal(response.status, 403, `Expected 403 for root LIST, got ${response.status}`);
    });

    it('denies list on unmatched prefix', async () => {
      const response = await fetch(listUrl(PRIVATE_FILE.prefix));
      assert.equal(
        response.status,
        403,
        `Expected 403 for LIST prefix=${PRIVATE_FILE.prefix}, got ${response.status}`,
      );
    });
  });

  describe('unauthenticated writes', () => {
    for (const file of [...PUBLIC_FILES, PRIVATE_FILE]) {
      it(`denies upload under ${file.prefix}`, async () => {
        const targetPath = `${file.prefix}unauthorized-upload.bin`;
        const response = await fetch(uploadUrl(targetPath), {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: 'unauthorized',
        });
        assert.equal(
          response.status,
          403,
          `Expected 403 for POST upload to ${targetPath}, got ${response.status}`,
        );
      });
    }
  });
});
