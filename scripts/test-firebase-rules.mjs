import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  deleteObject,
  getBytes,
  getMetadata,
  list,
  listAll,
  ref,
  uploadBytes,
} from 'firebase/storage';
import { ROOT_DIR, resolveProjectId } from './lib/script-utils.mjs';

function parseHostPort(rawHost, fallbackHost, fallbackPort) {
  const value = (rawHost || '').trim().replace(/^https?:\/\//, '');
  if (!value) {
    return { host: fallbackHost, port: fallbackPort };
  }
  const lastColon = value.lastIndexOf(':');
  if (lastColon === -1) {
    return { host: value, port: fallbackPort };
  }
  const host = value.slice(0, lastColon) || fallbackHost;
  const port = Number.parseInt(value.slice(lastColon + 1), 10);
  return {
    host,
    port: Number.isInteger(port) ? port : fallbackPort,
  };
}

const projectId = await resolveProjectId(
  process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '',
);

const firestoreEmulator = parseHostPort(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1', 8080);
const storageEmulator = parseHostPort(
  process.env.FIREBASE_STORAGE_EMULATOR_HOST || process.env.STORAGE_EMULATOR_HOST,
  '127.0.0.1',
  9199,
);

const [firestoreRules, storageRules] = await Promise.all([
  readFile(path.join(ROOT_DIR, 'firestore.rules'), 'utf8'),
  readFile(path.join(ROOT_DIR, 'storage.rules'), 'utf8'),
]);

let testEnv;

const PUBLIC_COLLECTIONS = ['launches', 'bairros'];
const PUBLISHED_ID = 'rules-test-published';
const DRAFT_ID = 'rules-test-draft';
const MISSING_FLAG_ID = 'rules-test-missing-flag';
const LEAD_ID = 'rules-test-lead-1';

const PUBLIC_STORAGE_PATHS = [
  {
    label: '/launches/{slug}/images/{fileName}',
    path: 'launches/prime-view/images/hero.webp',
    prefix: 'launches/prime-view/images',
    contentType: 'image/webp',
  },
  {
    label: '/launches/{slug}/docs/{fileName}',
    path: 'launches/prime-view/docs/book.pdf',
    prefix: 'launches/prime-view/docs',
    contentType: 'application/pdf',
  },
  {
    label: '/site/images/{fileName}',
    path: 'site/images/og-cover.webp',
    prefix: 'site/images',
    contentType: 'image/webp',
  },
];

const DENIED_STORAGE_PATHS = [
  'launches/prime-view/private/secret.txt',
  'launches/prime-view/images/nested/sub.webp',
  'site/docs/internal.pdf',
  'leads/export.csv',
  'private/secret.txt',
];

const DENIED_STORAGE_PREFIXES = [
  'launches/prime-view/private',
  'launches/prime-view/images/nested',
  'site/docs',
  'leads',
  'private',
];

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: firestoreEmulator.host,
      port: firestoreEmulator.port,
      rules: firestoreRules,
    },
    storage: {
      host: storageEmulator.host,
      port: storageEmulator.port,
      rules: storageRules,
    },
  });

  await testEnv.clearFirestore();
  await testEnv.clearStorage();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const adminDb = context.firestore();
    const adminStorage = context.storage();

    for (const col of PUBLIC_COLLECTIONS) {
      await Promise.all([
        setDoc(doc(adminDb, col, PUBLISHED_ID), {
          slug: PUBLISHED_ID,
          published: true,
          order: 1,
        }),
        setDoc(doc(adminDb, col, DRAFT_ID), {
          slug: DRAFT_ID,
          published: false,
          order: 2,
        }),
        setDoc(doc(adminDb, col, MISSING_FLAG_ID), {
          slug: MISSING_FLAG_ID,
          order: 3,
        }),
      ]);
    }

    await setDoc(doc(adminDb, 'leads', LEAD_ID), {
      name: 'Maria Silva',
      phone: '+5531999990000',
      launchSlug: 'prime-view',
      launchName: 'Prime View',
      source: 'web-seo:test',
    });

    await setDoc(doc(adminDb, 'admin', 'config'), {
      internalOnly: true,
    });

    await setDoc(doc(adminDb, 'launches', PUBLISHED_ID, 'private', 'note'), {
      secret: 'do-not-expose',
    });

    const samplePayload = new Uint8Array(Buffer.from('terraco-rules-test-fixture'));
    await Promise.all([
      ...PUBLIC_STORAGE_PATHS.map((entry) =>
        uploadBytes(ref(adminStorage, entry.path), samplePayload, {
          contentType: entry.contentType,
        }),
      ),
      ...DENIED_STORAGE_PATHS.map((filePath) =>
        uploadBytes(ref(adminStorage, filePath), samplePayload, {
          contentType: 'text/plain',
        }),
      ),
    ]);
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

describe('Firestore security rules (firestore.rules)', () => {
  for (const col of PUBLIC_COLLECTIONS) {
    describe(`collection /${col}/{slug}`, () => {
      it(`allows unauthenticated read of published ${col} document`, async () => {
        const db = testEnv.unauthenticatedContext().firestore();
        const snap = await assertSucceeds(getDoc(doc(db, col, PUBLISHED_ID)));
        assert.equal(snap.exists(), true);
        assert.equal(snap.data()?.published, true);
      });

      it(`denies unauthenticated read of draft ${col} document (published == false)`, async () => {
        const db = testEnv.unauthenticatedContext().firestore();
        await assertFails(getDoc(doc(db, col, DRAFT_ID)));
      });

      it(`denies unauthenticated read of ${col} document missing published flag`, async () => {
        const db = testEnv.unauthenticatedContext().firestore();
        await assertFails(getDoc(doc(db, col, MISSING_FLAG_ID)));
      });

      it(`allows public filtered and ordered list query on ${col} where published == true`, async () => {
        const db = testEnv.unauthenticatedContext().firestore();
        const q = query(
          collection(db, col),
          where('published', '==', true),
          orderBy('order', 'asc'),
        );
        const snap = await assertSucceeds(getDocs(q));
        const ids = snap.docs.map((d) => d.id);
        assert.ok(ids.includes(PUBLISHED_ID), `expected ${PUBLISHED_ID} in query results`);
        assert.ok(!ids.includes(DRAFT_ID), `unexpected draft ${DRAFT_ID} in query results`);
        assert.ok(!ids.includes(MISSING_FLAG_ID), `unexpected ${MISSING_FLAG_ID} in query results`);
      });

      it(`denies unfiltered list query on ${col}`, async () => {
        const db = testEnv.unauthenticatedContext().firestore();
        await assertFails(getDocs(collection(db, col)));
      });

      it(`denies unauthenticated create, update, and delete on ${col}`, async () => {
        const db = testEnv.unauthenticatedContext().firestore();
        await assertFails(
          setDoc(doc(db, col, 'unauthorized-new'), { slug: 'unauthorized-new', published: true }),
        );
        await assertFails(updateDoc(doc(db, col, PUBLISHED_ID), { published: false }));
        await assertFails(deleteDoc(doc(db, col, PUBLISHED_ID)));
      });

      it(`denies authenticated create, update, and delete on ${col}`, async () => {
        const db = testEnv.authenticatedContext('user-123').firestore();
        await assertFails(
          setDoc(doc(db, col, 'auth-unauthorized-new'), {
            slug: 'auth-unauthorized-new',
            published: true,
          }),
        );
        await assertFails(updateDoc(doc(db, col, PUBLISHED_ID), { published: false }));
        await assertFails(deleteDoc(doc(db, col, PUBLISHED_ID)));
      });
    });
  }

  describe('collection /leads/{leadId} (PII protection)', () => {
    it('denies unauthenticated get and list on leads', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(db, 'leads', LEAD_ID)));
      await assertFails(getDocs(collection(db, 'leads')));
    });

    it('denies authenticated get and list on leads', async () => {
      const db = testEnv.authenticatedContext('user-123').firestore();
      await assertFails(getDoc(doc(db, 'leads', LEAD_ID)));
      await assertFails(getDocs(collection(db, 'leads')));
    });

    it('denies unauthenticated create, update, and delete on leads', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(
        setDoc(doc(db, 'leads', 'new-lead'), { name: 'Attacker', phone: '+5531000000000' }),
      );
      await assertFails(updateDoc(doc(db, 'leads', LEAD_ID), { name: 'Tampered' }));
      await assertFails(deleteDoc(doc(db, 'leads', LEAD_ID)));
    });

    it('denies authenticated create, update, and delete on leads', async () => {
      const db = testEnv.authenticatedContext('user-123').firestore();
      await assertFails(
        setDoc(doc(db, 'leads', 'auth-new-lead'), { name: 'Attacker', phone: '+5531000000000' }),
      );
      await assertFails(updateDoc(doc(db, 'leads', LEAD_ID), { name: 'Tampered' }));
      await assertFails(deleteDoc(doc(db, 'leads', LEAD_ID)));
    });
  });

  describe('unmatched paths and subcollections (default deny)', () => {
    it('denies unauthenticated read and write on unmatched collections and subcollections', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(db, 'admin', 'config')));
      await assertFails(getDocs(collection(db, 'admin')));
      await assertFails(setDoc(doc(db, 'admin', 'injected'), { ok: true }));
      await assertFails(getDoc(doc(db, 'launches', PUBLISHED_ID, 'private', 'note')));
      await assertFails(setDoc(doc(db, 'launches', PUBLISHED_ID, 'private', 'new'), { ok: true }));
    });

    it('denies authenticated read and write on unmatched collections and subcollections', async () => {
      const db = testEnv.authenticatedContext('user-123').firestore();
      await assertFails(getDoc(doc(db, 'admin', 'config')));
      await assertFails(getDocs(collection(db, 'admin')));
      await assertFails(setDoc(doc(db, 'admin', 'injected'), { ok: true }));
      await assertFails(getDoc(doc(db, 'launches', PUBLISHED_ID, 'private', 'note')));
      await assertFails(setDoc(doc(db, 'launches', PUBLISHED_ID, 'private', 'new'), { ok: true }));
    });
  });
});

describe('Storage security rules (storage.rules)', () => {
  const payload = new Uint8Array(Buffer.from('unauthorized-upload'));

  for (const entry of PUBLIC_STORAGE_PATHS) {
    describe(`prefix ${entry.label}`, () => {
      it(`allows public unauthenticated read on ${entry.path}`, async () => {
        const storage = testEnv.unauthenticatedContext().storage();
        const metadata = await assertSucceeds(getMetadata(ref(storage, entry.path)));
        assert.equal(metadata.fullPath, entry.path);
        const bytes = await assertSucceeds(getBytes(ref(storage, entry.path)));
        assert.ok(bytes.byteLength > 0);
      });

      it(`denies unauthenticated write and delete on ${entry.path}`, async () => {
        const storage = testEnv.unauthenticatedContext().storage();
        await assertFails(uploadBytes(ref(storage, entry.path), payload));
        await assertFails(deleteObject(ref(storage, entry.path)));
      });

      it(`denies authenticated write and delete on ${entry.path}`, async () => {
        const storage = testEnv.authenticatedContext('user-123').storage();
        await assertFails(uploadBytes(ref(storage, entry.path), payload));
        await assertFails(deleteObject(ref(storage, entry.path)));
      });

      it(`denies unauthenticated prefix listing on ${entry.prefix}`, async () => {
        const storage = testEnv.unauthenticatedContext().storage();
        await assertFails(list(ref(storage, entry.prefix)));
        await assertFails(listAll(ref(storage, entry.prefix)));
      });

      it(`denies authenticated prefix listing on ${entry.prefix}`, async () => {
        const storage = testEnv.authenticatedContext('user-123').storage();
        await assertFails(list(ref(storage, entry.prefix)));
        await assertFails(listAll(ref(storage, entry.prefix)));
      });
    });
  }

  describe('bucket root listing', () => {
    it('denies unauthenticated root bucket listing', async () => {
      const storage = testEnv.unauthenticatedContext().storage();
      await assertFails(list(ref(storage)));
      await assertFails(listAll(ref(storage)));
    });

    it('denies authenticated root bucket listing', async () => {
      const storage = testEnv.authenticatedContext('user-123').storage();
      await assertFails(list(ref(storage)));
      await assertFails(listAll(ref(storage)));
    });
  });

  describe('unmatched paths (default deny)', () => {
    for (const filePath of DENIED_STORAGE_PATHS) {
      it(`denies unauthenticated read, write, and delete on ${filePath}`, async () => {
        const storage = testEnv.unauthenticatedContext().storage();
        await assertFails(getMetadata(ref(storage, filePath)));
        await assertFails(getBytes(ref(storage, filePath)));
        await assertFails(uploadBytes(ref(storage, filePath), payload));
        await assertFails(deleteObject(ref(storage, filePath)));
      });

      it(`denies authenticated read, write, and delete on ${filePath}`, async () => {
        const storage = testEnv.authenticatedContext('user-123').storage();
        await assertFails(getMetadata(ref(storage, filePath)));
        await assertFails(getBytes(ref(storage, filePath)));
        await assertFails(uploadBytes(ref(storage, filePath), payload));
        await assertFails(deleteObject(ref(storage, filePath)));
      });
    }

    for (const prefix of DENIED_STORAGE_PREFIXES) {
      it(`denies unauthenticated prefix listing on ${prefix}`, async () => {
        const storage = testEnv.unauthenticatedContext().storage();
        await assertFails(list(ref(storage, prefix)));
        await assertFails(listAll(ref(storage, prefix)));
      });

      it(`denies authenticated prefix listing on ${prefix}`, async () => {
        const storage = testEnv.authenticatedContext('user-123').storage();
        await assertFails(list(ref(storage, prefix)));
        await assertFails(listAll(ref(storage, prefix)));
      });
    }
  });
});
