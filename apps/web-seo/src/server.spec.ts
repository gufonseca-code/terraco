import { describe, expect, it, vi } from 'vitest';
import {
  CATALOG_EXPLORER_QUERY_KEYS,
  CATALOG_NOINDEX_QUERY_KEYS,
  LEGACY_CATALOG_COMPARISON_QUERY_KEY,
} from './app/core/catalog-query.contract';

vi.mock('@angular/ssr/node', () => ({
  AngularNodeAppEngine: class {
    handle = vi.fn().mockResolvedValue(null);
  },
  createNodeRequestHandler: vi.fn((handler: unknown) => handler),
  isMainModule: vi.fn(() => false),
  writeResponseToNodeResponse: vi.fn(),
}));

describe('server catalog query contract integration', () => {
  it('flags all ten catalog explorer keys and legacy comparar key for X-Robots-Tag noindex, follow', async () => {
    const { hasCatalogFilterQuery } = await import('./server');

    for (const key of CATALOG_EXPLORER_QUERY_KEYS) {
      expect(hasCatalogFilterQuery({ [key]: 'valor' })).toBe(true);
    }

    expect(hasCatalogFilterQuery({ [LEGACY_CATALOG_COMPARISON_QUERY_KEY]: 'prime-view' })).toBe(
      true,
    );
    expect(CATALOG_NOINDEX_QUERY_KEYS).toContain(LEGACY_CATALOG_COMPARISON_QUERY_KEY);
  });

  it('flags default or invalid bounded values as catalog filter queries', async () => {
    const { hasCatalogFilterQuery } = await import('./server');

    expect(hasCatalogFilterQuery({ visao: 'lista' })).toBe(true);
    expect(hasCatalogFilterQuery({ precoMax: '999999' })).toBe(true);
    expect(hasCatalogFilterQuery({ ordenar: 'relevancia' })).toBe(true);
  });

  it('does not flag clean or tracking-only query objects', async () => {
    const { hasCatalogFilterQuery } = await import('./server');

    expect(hasCatalogFilterQuery({})).toBe(false);
    expect(hasCatalogFilterQuery({ utm_source: 'google', fbclid: '123' })).toBe(false);
  });
});
