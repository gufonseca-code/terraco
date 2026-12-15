import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const RAW_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const EMULATOR_HOST = RAW_EMULATOR_HOST.replace(/^https?:\/\//, '');
const EMULATOR_ORIGIN = `http://${EMULATOR_HOST}`;
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || 'terraco-a5ff7';
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || '(default)';

process.env.FIRESTORE_EMULATOR_HOST = EMULATOR_HOST;

const DOCUMENTS_BASE_URL = `${EMULATOR_ORIGIN}/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${encodeURIComponent(DATABASE_ID)}/documents`;

const PUBLIC_COLLECTIONS = ['launches', 'bairros'];

const FIXTURES = {
  launches: {
    published: {
      id: 'rules-test-published-launch',
      data: {
        slug: 'rules-test-published-launch',
        nome: 'Published Launch',
        published: true,
        order: 1,
      },
    },
    unpublished: {
      id: 'rules-test-unpublished-launch',
      data: {
        slug: 'rules-test-unpublished-launch',
        nome: 'Unpublished Launch',
        published: false,
        order: 2,
      },
    },
    missingPublished: {
      id: 'rules-test-missing-published-launch',
      data: {
        slug: 'rules-test-missing-published-launch',
        nome: 'Missing Published Flag Launch',
        order: 3,
      },
    },
    subcollectionDoc: {
      subcollection: 'internal_notes',
      id: 'rules-test-launch-note',
      data: { note: 'internal launch note' },
    },
  },
  bairros: {
    published: {
      id: 'rules-test-published-bairro',
      data: {
        slug: 'rules-test-published-bairro',
        nome: 'Published Bairro',
        published: true,
        order: 1,
      },
    },
    unpublished: {
      id: 'rules-test-unpublished-bairro',
      data: {
        slug: 'rules-test-unpublished-bairro',
        nome: 'Unpublished Bairro',
        published: false,
        order: 2,
      },
    },
    missingPublished: {
      id: 'rules-test-missing-published-bairro',
      data: {
        slug: 'rules-test-missing-published-bairro',
        nome: 'Missing Published Flag Bairro',
        order: 3,
      },
    },
    subcollectionDoc: {
      subcollection: 'internal_notes',
      id: 'rules-test-bairro-note',
      data: { note: 'internal bairro note' },
    },
  },
  lead: {
    collection: 'leads',
    id: 'rules-test-lead-1',
    data: {
      name: 'Maria Silva',
      phone: '31999999999',
      launchSlug: 'rules-test-published-launch',
    },
  },
  unmatched: {
    collection: 'private_configs',
    id: 'rules-test-secret-1',
    data: {
      secret: 'do-not-expose',
    },
  },
};

function documentUrl(docPath) {
  return `${DOCUMENTS_BASE_URL}/${docPath}`;
}

function collectionUrl(collectionPath) {
  return `${DOCUMENTS_BASE_URL}/${collectionPath}`;
}

function createUrl(collectionPath, documentId) {
  const params = new URLSearchParams({ documentId });
  return `${DOCUMENTS_BASE_URL}/${collectionPath}?${params.toString()}`;
}

function runQueryUrl(parentDocPath = '') {
  if (parentDocPath) {
    return `${DOCUMENTS_BASE_URL}/${parentDocPath}:runQuery`;
  }
  return `${DOCUMENTS_BASE_URL}:runQuery`;
}

async function runStructuredQuery(structuredQuery, parentDocPath = '') {
  return fetch(runQueryUrl(parentDocPath), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery }),
  });
}

function extractDocumentIds(queryRows) {
  return queryRows
    .filter((row) => row && row.document && typeof row.document.name === 'string')
    .map((row) => row.document.name.split('/').pop());
}

describe('Cloud Firestore security rules', () => {
  /** @type {import('firebase-admin/firestore').Firestore} */
  let db;

  before(async () => {
    if (getApps().length === 0) {
      initializeApp({ projectId: PROJECT_ID });
    }

    db = getFirestore();

    for (const collection of PUBLIC_COLLECTIONS) {
      const fixture = FIXTURES[collection];
      await db.collection(collection).doc(fixture.published.id).set(fixture.published.data);
      await db.collection(collection).doc(fixture.unpublished.id).set(fixture.unpublished.data);
      await db
        .collection(collection)
        .doc(fixture.missingPublished.id)
        .set(fixture.missingPublished.data);
      await db
        .collection(collection)
        .doc(fixture.published.id)
        .collection(fixture.subcollectionDoc.subcollection)
        .doc(fixture.subcollectionDoc.id)
        .set(fixture.subcollectionDoc.data);
    }

    await db.collection(FIXTURES.lead.collection).doc(FIXTURES.lead.id).set(FIXTURES.lead.data);
    await db
      .collection(FIXTURES.unmatched.collection)
      .doc(FIXTURES.unmatched.id)
      .set(FIXTURES.unmatched.data);
  });

  after(async () => {
    if (!db) return;

    const cleanupRefs = [
      db.collection(FIXTURES.lead.collection).doc(FIXTURES.lead.id),
      db.collection(FIXTURES.unmatched.collection).doc(FIXTURES.unmatched.id),
    ];

    for (const collection of PUBLIC_COLLECTIONS) {
      const fixture = FIXTURES[collection];
      cleanupRefs.push(
        db
          .collection(collection)
          .doc(fixture.published.id)
          .collection(fixture.subcollectionDoc.subcollection)
          .doc(fixture.subcollectionDoc.id),
        db.collection(collection).doc(fixture.published.id),
        db.collection(collection).doc(fixture.unpublished.id),
        db.collection(collection).doc(fixture.missingPublished.id),
      );
    }

    await Promise.all(cleanupRefs.map((ref) => ref.delete()));
  });

  for (const collection of PUBLIC_COLLECTIONS) {
    const fixture = FIXTURES[collection];

    describe(`public catalog collection: /${collection}/{slug}`, () => {
      it(`allows unauthenticated get on published ${collection} document`, async () => {
        const response = await fetch(documentUrl(`${collection}/${fixture.published.id}`));
        assert.equal(
          response.status,
          200,
          `Expected 200 for GET ${collection}/${fixture.published.id}, got ${response.status}`,
        );
        const body = await response.json();
        assert.equal(body.fields?.slug?.stringValue, fixture.published.id);
        assert.equal(body.fields?.published?.booleanValue, true);
      });

      it(`allows unauthenticated list query filtered by published == true on ${collection}`, async () => {
        const response = await runStructuredQuery({
          from: [{ collectionId: collection }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'published' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
        });
        assert.equal(
          response.status,
          200,
          `Expected 200 for published == true query on ${collection}, got ${response.status}`,
        );
        const rows = await response.json();
        const docIds = extractDocumentIds(rows);
        assert.ok(
          docIds.includes(fixture.published.id),
          `Expected published doc ${fixture.published.id} in query results: ${JSON.stringify(docIds)}`,
        );
        assert.ok(
          !docIds.includes(fixture.unpublished.id),
          `Did not expect unpublished doc ${fixture.unpublished.id} in query results`,
        );
        assert.ok(
          !docIds.includes(fixture.missingPublished.id),
          `Did not expect missing-published doc ${fixture.missingPublished.id} in query results`,
        );
      });

      it(`allows unauthenticated list query filtered by published == true and ordered by order on ${collection}`, async () => {
        const response = await runStructuredQuery({
          from: [{ collectionId: collection }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'published' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
          orderBy: [{ field: { fieldPath: 'order' }, direction: 'ASCENDING' }],
        });
        assert.equal(
          response.status,
          200,
          `Expected 200 for ordered published == true query on ${collection}, got ${response.status}`,
        );
        const rows = await response.json();
        const docIds = extractDocumentIds(rows);
        assert.ok(docIds.includes(fixture.published.id));
        assert.ok(!docIds.includes(fixture.unpublished.id));
        assert.ok(!docIds.includes(fixture.missingPublished.id));
      });

      it(`denies unauthenticated get on ${collection} document with published == false`, async () => {
        const response = await fetch(documentUrl(`${collection}/${fixture.unpublished.id}`));
        assert.equal(
          response.status,
          403,
          `Expected 403 for GET ${collection}/${fixture.unpublished.id}, got ${response.status}`,
        );
      });

      it(`denies unauthenticated get on ${collection} document missing published field`, async () => {
        const response = await fetch(documentUrl(`${collection}/${fixture.missingPublished.id}`));
        assert.equal(
          response.status,
          403,
          `Expected 403 for GET ${collection}/${fixture.missingPublished.id}, got ${response.status}`,
        );
      });

      it(`denies unfiltered collection list (REST GET) on ${collection}`, async () => {
        const response = await fetch(collectionUrl(collection));
        assert.equal(
          response.status,
          403,
          `Expected 403 for unfiltered GET /${collection}, got ${response.status}`,
        );
      });

      it(`denies unfiltered structured query on ${collection}`, async () => {
        const response = await runStructuredQuery({
          from: [{ collectionId: collection }],
        });
        assert.equal(
          response.status,
          403,
          `Expected 403 for unfiltered runQuery on ${collection}, got ${response.status}`,
        );
      });

      it(`denies list query filtered by published == false on ${collection}`, async () => {
        const response = await runStructuredQuery({
          from: [{ collectionId: collection }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'published' },
              op: 'EQUAL',
              value: { booleanValue: false },
            },
          },
        });
        assert.equal(
          response.status,
          403,
          `Expected 403 for published == false query on ${collection}, got ${response.status}`,
        );
      });

      it(`denies client create on ${collection}`, async () => {
        const response = await fetch(createUrl(collection, 'rules-test-unauthorized-create'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              slug: { stringValue: 'rules-test-unauthorized-create' },
              published: { booleanValue: true },
            },
          }),
        });
        assert.equal(
          response.status,
          403,
          `Expected 403 for CREATE on ${collection}, got ${response.status}`,
        );
      });

      it(`denies client update on ${collection}`, async () => {
        const response = await fetch(documentUrl(`${collection}/${fixture.published.id}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              slug: { stringValue: fixture.published.id },
              nome: { stringValue: 'Tampered Name' },
              published: { booleanValue: true },
            },
          }),
        });
        assert.equal(
          response.status,
          403,
          `Expected 403 for UPDATE on ${collection}/${fixture.published.id}, got ${response.status}`,
        );
      });

      it(`denies client delete on ${collection}`, async () => {
        const response = await fetch(documentUrl(`${collection}/${fixture.published.id}`), {
          method: 'DELETE',
        });
        assert.equal(
          response.status,
          403,
          `Expected 403 for DELETE on ${collection}/${fixture.published.id}, got ${response.status}`,
        );
      });
    });
  }

  describe('server-only collection: /leads/{leadId}', () => {
    const leadPath = `${FIXTURES.lead.collection}/${FIXTURES.lead.id}`;

    it('denies client get on /leads/{leadId}', async () => {
      const response = await fetch(documentUrl(leadPath));
      assert.equal(
        response.status,
        403,
        `Expected 403 for GET ${leadPath}, got ${response.status}`,
      );
    });

    it('denies client list on /leads', async () => {
      const response = await fetch(collectionUrl(FIXTURES.lead.collection));
      assert.equal(
        response.status,
        403,
        `Expected 403 for LIST ${FIXTURES.lead.collection}, got ${response.status}`,
      );
    });

    it('denies client query on /leads', async () => {
      const response = await runStructuredQuery({
        from: [{ collectionId: FIXTURES.lead.collection }],
      });
      assert.equal(
        response.status,
        403,
        `Expected 403 for runQuery on ${FIXTURES.lead.collection}, got ${response.status}`,
      );
    });

    it('denies client create on /leads', async () => {
      const response = await fetch(createUrl(FIXTURES.lead.collection, 'rules-test-lead-new'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            name: { stringValue: 'Unauthorized Lead' },
            phone: { stringValue: '31988888888' },
          },
        }),
      });
      assert.equal(
        response.status,
        403,
        `Expected 403 for CREATE on leads, got ${response.status}`,
      );
    });

    it('denies client update on /leads/{leadId}', async () => {
      const response = await fetch(documentUrl(leadPath), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            name: { stringValue: 'Tampered Lead' },
          },
        }),
      });
      assert.equal(
        response.status,
        403,
        `Expected 403 for UPDATE on ${leadPath}, got ${response.status}`,
      );
    });

    it('denies client delete on /leads/{leadId}', async () => {
      const response = await fetch(documentUrl(leadPath), {
        method: 'DELETE',
      });
      assert.equal(
        response.status,
        403,
        `Expected 403 for DELETE on ${leadPath}, got ${response.status}`,
      );
    });
  });

  describe('default-deny unmatched paths and subcollections', () => {
    const unmatchedPath = `${FIXTURES.unmatched.collection}/${FIXTURES.unmatched.id}`;

    it('denies client get, list, create, update, and delete on unmatched collection', async () => {
      const getRes = await fetch(documentUrl(unmatchedPath));
      assert.equal(
        getRes.status,
        403,
        `Expected 403 for GET ${unmatchedPath}, got ${getRes.status}`,
      );

      const listRes = await fetch(collectionUrl(FIXTURES.unmatched.collection));
      assert.equal(
        listRes.status,
        403,
        `Expected 403 for LIST ${FIXTURES.unmatched.collection}, got ${listRes.status}`,
      );

      const createRes = await fetch(
        createUrl(FIXTURES.unmatched.collection, 'rules-test-secret-new'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: { secret: { stringValue: 'new' } } }),
        },
      );
      assert.equal(
        createRes.status,
        403,
        `Expected 403 for CREATE on ${FIXTURES.unmatched.collection}, got ${createRes.status}`,
      );

      const updateRes = await fetch(documentUrl(unmatchedPath), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { secret: { stringValue: 'tampered' } } }),
      });
      assert.equal(
        updateRes.status,
        403,
        `Expected 403 for UPDATE on ${unmatchedPath}, got ${updateRes.status}`,
      );

      const deleteRes = await fetch(documentUrl(unmatchedPath), { method: 'DELETE' });
      assert.equal(
        deleteRes.status,
        403,
        `Expected 403 for DELETE on ${unmatchedPath}, got ${deleteRes.status}`,
      );
    });

    for (const collection of PUBLIC_COLLECTIONS) {
      const fixture = FIXTURES[collection];
      const parentPath = `${collection}/${fixture.published.id}`;
      const subCollectionPath = `${parentPath}/${fixture.subcollectionDoc.subcollection}`;
      const subDocPath = `${subCollectionPath}/${fixture.subcollectionDoc.id}`;

      it(`denies client reads and writes on subcollection under /${collection}/{slug}`, async () => {
        const getRes = await fetch(documentUrl(subDocPath));
        assert.equal(
          getRes.status,
          403,
          `Expected 403 for GET ${subDocPath}, got ${getRes.status}`,
        );

        const listRes = await fetch(collectionUrl(subCollectionPath));
        assert.equal(
          listRes.status,
          403,
          `Expected 403 for LIST ${subCollectionPath}, got ${listRes.status}`,
        );

        const queryRes = await runStructuredQuery(
          { from: [{ collectionId: fixture.subcollectionDoc.subcollection }] },
          parentPath,
        );
        assert.equal(
          queryRes.status,
          403,
          `Expected 403 for runQuery on ${subCollectionPath}, got ${queryRes.status}`,
        );

        const createRes = await fetch(createUrl(subCollectionPath, 'rules-test-sub-new'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: { note: { stringValue: 'unauthorized' } } }),
        });
        assert.equal(
          createRes.status,
          403,
          `Expected 403 for CREATE on ${subCollectionPath}, got ${createRes.status}`,
        );

        const updateRes = await fetch(documentUrl(subDocPath), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: { note: { stringValue: 'tampered' } } }),
        });
        assert.equal(
          updateRes.status,
          403,
          `Expected 403 for UPDATE on ${subDocPath}, got ${updateRes.status}`,
        );

        const deleteRes = await fetch(documentUrl(subDocPath), { method: 'DELETE' });
        assert.equal(
          deleteRes.status,
          403,
          `Expected 403 for DELETE on ${subDocPath}, got ${deleteRes.status}`,
        );
      });
    }
  });
});
