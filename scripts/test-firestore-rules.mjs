import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { getFirestore } from 'firebase-admin/firestore';
import { ensureEmulatorHost, ensureFirebaseApp, resolveProjectId } from './lib/script-utils.mjs';

const COLLECTIONS = ['launches', 'bairros'];
const PUBLISHED_ID = '__rules-test-published';
const DRAFT_ID = '__rules-test-draft';
const MISSING_FLAG_ID = '__rules-test-missing-flag';
const TEST_DOC_IDS = [PUBLISHED_ID, DRAFT_ID, MISSING_FLAG_ID];

const emulatorHost = ensureEmulatorHost('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080', true);
const projectId = await resolveProjectId(
  process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '',
);

ensureFirebaseApp({ projectId, useEmulator: true });
const adminDb = getFirestore();

const baseDocumentsUrl = `http://${emulatorHost}/v1/projects/${projectId}/databases/(default)/documents`;

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json();
  return { status: response.status, body };
}

function assertPermissionDenied({ status, body }, context) {
  assert.equal(
    status,
    403,
    `${context}: expected HTTP 403, got ${status} (${JSON.stringify(body)})`,
  );
  const errorStatus = Array.isArray(body) ? body[0]?.error?.status : body?.error?.status;
  assert.equal(
    errorStatus,
    'PERMISSION_DENIED',
    `${context}: expected PERMISSION_DENIED, got ${JSON.stringify(body)}`,
  );
}

describe('Firestore security rules (published flag enforcement)', () => {
  before(async () => {
    for (const col of COLLECTIONS) {
      await Promise.all([
        adminDb.collection(col).doc(PUBLISHED_ID).set({
          slug: PUBLISHED_ID,
          published: true,
          order: 1,
        }),
        adminDb.collection(col).doc(DRAFT_ID).set({
          slug: DRAFT_ID,
          published: false,
          order: 2,
        }),
        adminDb.collection(col).doc(MISSING_FLAG_ID).set({
          slug: MISSING_FLAG_ID,
          order: 3,
        }),
      ]);
    }
  });

  after(async () => {
    for (const col of COLLECTIONS) {
      await Promise.all(TEST_DOC_IDS.map((id) => adminDb.collection(col).doc(id).delete()));
    }
  });

  for (const col of COLLECTIONS) {
    it(`allows unauthenticated read of ${col}/{slug} when published is true`, async () => {
      const res = await requestJson(`${baseDocumentsUrl}/${col}/${PUBLISHED_ID}`);
      assert.equal(res.status, 200);
      assert.equal(res.body?.fields?.published?.booleanValue, true);
    });

    it(`denies unauthenticated read of ${col}/{slug} when published is false`, async () => {
      const res = await requestJson(`${baseDocumentsUrl}/${col}/${DRAFT_ID}`);
      assertPermissionDenied(res, `GET ${col}/${DRAFT_ID}`);
    });

    it(`denies unauthenticated read of ${col}/{slug} when published is omitted`, async () => {
      const res = await requestJson(`${baseDocumentsUrl}/${col}/${MISSING_FLAG_ID}`);
      assertPermissionDenied(res, `GET ${col}/${MISSING_FLAG_ID}`);
    });

    it(`allows unauthenticated filtered list query on ${col} where published == true`, async () => {
      const res = await requestJson(`${baseDocumentsUrl}:runQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: col }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'published' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
          },
        }),
      });
      assert.equal(res.status, 200, `filtered query failed: ${JSON.stringify(res.body)}`);
      const returnedIds = res.body
        .filter((entry) => entry.document?.name)
        .map((entry) => entry.document.name.split('/').pop());

      assert.ok(returnedIds.includes(PUBLISHED_ID), `expected ${PUBLISHED_ID} in results`);
      assert.ok(!returnedIds.includes(DRAFT_ID), `unexpected ${DRAFT_ID} in results`);
      assert.ok(!returnedIds.includes(MISSING_FLAG_ID), `unexpected ${MISSING_FLAG_ID} in results`);
    });

    it(`allows unauthenticated ordered list query on ${col} where published == true`, async () => {
      const res = await requestJson(`${baseDocumentsUrl}:runQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: col }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'published' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
            orderBy: [{ field: { fieldPath: 'order' }, direction: 'ASCENDING' }],
          },
        }),
      });
      assert.equal(res.status, 200, `ordered query failed: ${JSON.stringify(res.body)}`);
      const returnedIds = res.body
        .filter((entry) => entry.document?.name)
        .map((entry) => entry.document.name.split('/').pop());

      assert.ok(returnedIds.includes(PUBLISHED_ID), `expected ${PUBLISHED_ID} in ordered results`);
      assert.ok(!returnedIds.includes(DRAFT_ID), `unexpected ${DRAFT_ID} in ordered results`);
      assert.ok(
        !returnedIds.includes(MISSING_FLAG_ID),
        `unexpected ${MISSING_FLAG_ID} in ordered results`,
      );
    });

    it(`denies unauthenticated unfiltered list read on ${col}`, async () => {
      const res = await requestJson(`${baseDocumentsUrl}/${col}`);
      assertPermissionDenied(res, `LIST ${col}`);
    });

    it(`denies unauthenticated write on ${col}/{slug}`, async () => {
      const res = await requestJson(`${baseDocumentsUrl}/${col}/${PUBLISHED_ID}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: { published: { booleanValue: false } },
        }),
      });
      assertPermissionDenied(res, `PATCH ${col}/${PUBLISHED_ID}`);
    });
  }

  it('denies unauthenticated client read, list, and write on server-only leads/{leadId}', async () => {
    const leadId = '__rules-test-lead';
    await adminDb.collection('leads').doc(leadId).set({
      name: 'Teste',
      preferredChannel: 'email',
      contactValue: 'teste@exemplo.com.br',
      launchSlug: 'prime-view',
      launchName: 'Prime View',
      source: 'web-seo:test',
    });

    try {
      const getRes = await requestJson(`${baseDocumentsUrl}/leads/${leadId}`);
      assertPermissionDenied(getRes, `GET leads/${leadId}`);

      const listRes = await requestJson(`${baseDocumentsUrl}/leads`);
      assertPermissionDenied(listRes, 'LIST leads');

      const writeRes = await requestJson(`${baseDocumentsUrl}/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: { name: { stringValue: 'Injected' } },
        }),
      });
      assertPermissionDenied(writeRes, `PATCH leads/${leadId}`);
    } finally {
      await adminDb.collection('leads').doc(leadId).delete();
    }
  });
});
