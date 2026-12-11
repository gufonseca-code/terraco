import { TransferState, makeStateKey } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { type FirebaseService } from './firebase.service';
import {
  type CatalogItemBase,
  FirestoreCatalogRepository,
  type ServerCatalogReader,
} from './firestore-catalog.repository';

interface RepoItem extends CatalogItemBase {
  name: string;
  tags?: string[];
}

interface RepoSummary {
  slug: string;
  name: string;
}

interface RepoComparison {
  slug: string;
  name: string;
}

const normalize = (slug: string, raw: Record<string, unknown>): RepoItem => ({
  slug,
  name: typeof raw['name'] === 'string' ? raw['name'] : slug,
  published: raw['published'] !== false,
  ...(Array.isArray(raw['tags']) ? { tags: raw['tags'] as string[] } : {}),
});

const toSummary = (item: RepoItem | RepoSummary): RepoSummary => ({
  slug: item.slug,
  name: item.name,
});

const toComparison = (item: RepoItem): RepoComparison => ({
  slug: item.slug,
  name: item.name,
});

describe('FirestoreCatalogRepository comparison projection isolation', () => {
  it('isolates loadComparisonBySlugs cache and TransferState key from detailCache and detailStateKey', async () => {
    const transferState = new TransferState();
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn(async (slug: string) =>
        slug === 'alpha'
          ? { slug: 'alpha', name: 'Alpha Full', published: true, tags: ['heavy-detail'] }
          : undefined,
      ),
    };

    const serverRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary, RepoComparison>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      toComparison,
      loadStaticFallback: async () => [],
      browserReadPolicy: 'static-first',
    });

    const comparison = await serverRepo.loadComparisonBySlugs(['alpha', 'missing']);
    expect(comparison).toEqual([{ slug: 'alpha', name: 'Alpha Full' }]);
    expect('tags' in (comparison[0] as unknown as Record<string, unknown>)).toBe(false);

    // Detail cache and detail TransferState keys must remain untouched
    expect(serverRepo.getBySlug('alpha')).toBeUndefined();
    expect(
      transferState.hasKey(makeStateKey<RepoItem | null>('terraco:firestore:widgets:detail:alpha')),
    ).toBe(false);
    expect(
      transferState.hasKey(
        makeStateKey<RepoComparison | null>('terraco:firestore:widgets:comparison:alpha'),
      ),
    ).toBe(true);
    expect(
      transferState.hasKey(
        makeStateKey<RepoComparison | null>('terraco:firestore:widgets:comparison:missing'),
      ),
    ).toBe(true);

    // Browser hydrates from comparison TransferState with 0 Firestore reads and 0 static loads
    const staticFallbackSpy = vi
      .fn()
      .mockResolvedValue([
        { slug: 'alpha', name: 'Alpha Static Full', published: true, tags: ['full-detail'] },
      ]);
    const browserFirestoreSpy = vi.fn().mockResolvedValue(null);
    const browserRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary, RepoComparison>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState,
      firebase: { getFirestore: browserFirestoreSpy } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      toComparison,
      loadStaticFallback: staticFallbackSpy,
      browserReadPolicy: 'static-first',
    });

    const hydrated = await browserRepo.loadComparisonBySlugs(['alpha', 'missing']);
    expect(hydrated).toEqual([{ slug: 'alpha', name: 'Alpha Full' }]);
    expect(browserFirestoreSpy).not.toHaveBeenCalled();
    expect(staticFallbackSpy).not.toHaveBeenCalled();
    expect(browserRepo.getBySlug('alpha')).toBeUndefined();

    // Subsequent detail navigation resolves the full record cleanly
    const detail = await browserRepo.loadBySlug('alpha');
    expect(detail?.tags).toEqual(['full-detail']);
  });

  it('reuses already-loaded detailCache entries without refetching while keeping detailCache intact', async () => {
    const transferState = new TransferState();
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue({
        slug: 'alpha',
        name: 'Alpha Full',
        published: true,
        tags: ['heavy-detail'],
      }),
    };

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary, RepoComparison>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      toComparison,
      loadStaticFallback: async () => [],
      browserReadPolicy: 'static-first',
    });

    await repo.loadBySlug('alpha');
    expect(serverReader.loadBySlug).toHaveBeenCalledTimes(1);

    const compared = await repo.loadComparisonBySlugs(['alpha']);
    expect(compared).toEqual([{ slug: 'alpha', name: 'Alpha Full' }]);
    expect(serverReader.loadBySlug).toHaveBeenCalledTimes(1);
    expect(repo.getBySlug('alpha')?.tags).toEqual(['heavy-detail']);
  });
});
