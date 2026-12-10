import { type Firestore } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createServerBairrosReader } from './server-bairros.reader';

describe('createServerBairrosReader', () => {
  let docGetMock: ReturnType<typeof vi.fn>;
  let docMock: ReturnType<typeof vi.fn>;
  let queryGetMock: ReturnType<typeof vi.fn>;
  let orderedLimitMock: ReturnType<typeof vi.fn>;
  let orderByMock: ReturnType<typeof vi.fn>;
  let fallbackGetMock: ReturnType<typeof vi.fn>;
  let fallbackLimitMock: ReturnType<typeof vi.fn>;
  let whereMock: ReturnType<typeof vi.fn>;
  let collectionGetMock: ReturnType<typeof vi.fn>;
  let collectionMock: ReturnType<typeof vi.fn>;
  let getDbMock: ReturnType<typeof vi.fn<() => Firestore>>;

  beforeEach(() => {
    docGetMock = vi.fn();
    docMock = vi.fn(() => ({ get: docGetMock }));
    queryGetMock = vi.fn();
    orderedLimitMock = vi.fn(() => ({ get: queryGetMock }));
    orderByMock = vi.fn(() => ({ limit: orderedLimitMock }));
    fallbackGetMock = vi.fn();
    fallbackLimitMock = vi.fn(() => ({ get: fallbackGetMock }));
    whereMock = vi.fn(() => ({ orderBy: orderByMock, limit: fallbackLimitMock }));
    collectionGetMock = vi.fn();
    collectionMock = vi.fn(() => ({
      doc: docMock,
      where: whereMock,
      get: collectionGetMock,
    }));
    getDbMock = vi.fn(() => ({ collection: collectionMock }) as unknown as Firestore);
  });

  it('executes a single indexed query in loadList() and normalizes results', async () => {
    queryGetMock.mockResolvedValueOnce({
      docs: [
        {
          id: 'estoril',
          data: () => ({
            slug: 'estoril',
            nome: 'Estoril (Live)',
            published: true,
            order: 0,
          }),
        },
      ],
    });

    const reader = createServerBairrosReader(getDbMock);
    const items = await reader.loadList();

    expect(getDbMock).toHaveBeenCalledTimes(1);
    expect(collectionMock).toHaveBeenCalledWith('bairros');
    expect(whereMock).toHaveBeenCalledWith('published', '==', true);
    expect(orderByMock).toHaveBeenCalledWith('order', 'asc');
    expect(orderedLimitMock).toHaveBeenCalledWith(200);
    expect(queryGetMock).toHaveBeenCalledTimes(1);
    expect(fallbackGetMock).not.toHaveBeenCalled();
    expect(collectionGetMock).not.toHaveBeenCalled();
    expect(items).toHaveLength(1);
    expect(items[0]?.slug).toBe('estoril');
    expect(items[0]?.nome).toBe('Estoril (Live)');
  });

  it('falls back to a bounded published-only query when the composite-indexed query rejects with missing index', async () => {
    queryGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: missing index'));
    fallbackGetMock.mockResolvedValueOnce({
      docs: [
        {
          id: 'buritis',
          data: () => ({ slug: 'buritis', nome: 'Buritis', published: true, order: 2 }),
        },
        {
          id: 'draft-bairro',
          data: () => ({ slug: 'draft-bairro', nome: 'Draft', published: false, order: 0 }),
        },
        {
          id: 'missing-published',
          data: () => ({ slug: 'missing-published', nome: 'Missing', order: 0 }),
        },
        {
          id: 'estoril',
          data: () => ({ slug: 'estoril', nome: 'Estoril', published: true, order: 1 }),
        },
      ],
    });

    const reader = createServerBairrosReader(getDbMock);
    const items = await reader.loadList();

    expect(queryGetMock).toHaveBeenCalledTimes(1);
    expect(orderedLimitMock).toHaveBeenCalledWith(200);
    expect(fallbackLimitMock).toHaveBeenCalledWith(200);
    expect(fallbackGetMock).toHaveBeenCalledTimes(1);
    expect(collectionGetMock).not.toHaveBeenCalled();
    expect(items.map((item) => item.slug)).toEqual(['estoril', 'buritis']);
  });

  it('rejects malformed slugs in loadBySlug() without touching Firestore', async () => {
    const reader = createServerBairrosReader(getDbMock);
    const invalidSlugs = [
      '',
      'estoril/internal/canary-doc',
      'estoril%2Finternal%2Fcanary-doc',
      '.',
      '..',
      ' estoril',
      'estoril ',
      'estoril bh',
    ];

    for (const slug of invalidSlugs) {
      await expect(reader.loadBySlug(slug)).resolves.toBeUndefined();
    }

    expect(getDbMock).not.toHaveBeenCalled();
    expect(collectionMock).not.toHaveBeenCalled();
    expect(docMock).not.toHaveBeenCalled();
    expect(docGetMock).not.toHaveBeenCalled();
  });

  it('resolves a valid published neighborhood slug case-insensitively', async () => {
    docGetMock.mockResolvedValueOnce({
      exists: true,
      id: 'estoril',
      data: () => ({
        slug: 'estoril',
        nome: 'Estoril',
        published: true,
        order: 0,
      }),
    });

    const reader = createServerBairrosReader(getDbMock);
    const result = await reader.loadBySlug('Estoril');

    expect(collectionMock).toHaveBeenCalledWith('bairros');
    expect(docMock).toHaveBeenCalledWith('estoril');
    expect(result?.slug).toBe('estoril');
    expect(result?.nome).toBe('Estoril');
  });

  it('returns undefined when document is missing or unpublished', async () => {
    docGetMock
      .mockResolvedValueOnce({ exists: false })
      .mockResolvedValueOnce({
        exists: true,
        id: 'draft-bairro',
        data: () => ({
          slug: 'draft-bairro',
          nome: 'Draft Bairro',
          published: false,
        }),
      })
      .mockResolvedValueOnce({
        exists: true,
        id: 'omitted-published',
        data: () => ({
          slug: 'omitted-published',
          nome: 'Omitted Published',
        }),
      });

    const reader = createServerBairrosReader(getDbMock);
    await expect(reader.loadBySlug('inexistente')).resolves.toBeUndefined();
    await expect(reader.loadBySlug('draft-bairro')).resolves.toBeUndefined();
    await expect(reader.loadBySlug('omitted-published')).resolves.toBeUndefined();
  });
});
