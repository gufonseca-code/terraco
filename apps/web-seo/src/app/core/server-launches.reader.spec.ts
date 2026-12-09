import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getMock, docMock, collectionMock, getFirestoreMock, getAppsMock, initializeAppMock } =
  vi.hoisted(() => {
    const get = vi.fn();
    const doc = vi.fn(() => ({ get }));
    const collection = vi.fn(() => ({ doc }));
    const getFirestore = vi.fn(() => ({ collection }));
    const getApps = vi.fn(() => []);
    const initializeApp = vi.fn(() => ({ name: 'terraco-ssr-admin' }));
    return {
      getMock: get,
      docMock: doc,
      collectionMock: collection,
      getFirestoreMock: getFirestore,
      getAppsMock: getApps,
      initializeAppMock: initializeApp,
    };
  });

vi.mock('firebase-admin/app', () => ({
  applicationDefault: vi.fn(() => ({})),
  getApps: getAppsMock,
  initializeApp: initializeAppMock,
}));

vi.mock('firebase-admin/firestore', () => ({
  getFirestore: getFirestoreMock,
}));

import { createServerLaunchesReader } from './server-launches.reader';

describe('createServerLaunchesReader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects malformed slugs without touching Firestore', async () => {
    const reader = createServerLaunchesReader();
    const invalidSlugs = [
      '',
      'prime-view/internal/canary-doc',
      'prime-view%2Finternal%2Fcanary-doc',
      '..',
      '../leads/doc',
      ' prime-view',
      'prime-view ',
      'prime view',
      'Prime-View',
    ];

    for (const slug of invalidSlugs) {
      await expect(reader.loadBySlug(slug)).resolves.toBeUndefined();
    }

    expect(getFirestoreMock).not.toHaveBeenCalled();
    expect(collectionMock).not.toHaveBeenCalled();
    expect(docMock).not.toHaveBeenCalled();
    expect(getMock).not.toHaveBeenCalled();
  });

  it('resolves a valid published launch slug from Firestore', async () => {
    getMock.mockResolvedValueOnce({
      exists: true,
      id: 'prime-view',
      data: () => ({
        slug: 'prime-view',
        nome: 'Prime View',
        published: true,
      }),
    });

    const reader = createServerLaunchesReader();
    const result = await reader.loadBySlug('prime-view');

    expect(collectionMock).toHaveBeenCalledWith('launches');
    expect(docMock).toHaveBeenCalledWith('prime-view');
    expect(result?.slug).toBe('prime-view');
    expect(result?.nome).toBe('Prime View');
  });

  it('returns undefined when document is unpublished or omits published', async () => {
    getMock.mockResolvedValueOnce({
      exists: true,
      id: 'draft-launch',
      data: () => ({
        slug: 'draft-launch',
        nome: 'Draft Launch',
      }),
    });

    const reader = createServerLaunchesReader();
    await expect(reader.loadBySlug('draft-launch')).resolves.toBeUndefined();
  });
});
