import { describe, expect, it } from 'vitest';
import {
  MAX_CATALOG_QUERY_VALUE_LENGTH,
  SSR_CATALOG_NO_STORE_CACHE_CONTROL,
  SSR_CATALOG_SEARCH_CACHE_CONTROL,
  normalizeCatalogRequestUrl,
  resolveCatalogCacheControl,
} from './server-catalog-query';

const DEFAULT_CACHE_CONTROL = 'public, max-age=0, s-maxage=300, stale-while-revalidate=60';

describe('server-catalog-query', () => {
  it('passes non-catalog routes through unchanged', () => {
    const home = normalizeCatalogRequestUrl('/?utm_source=google');
    expect(home.isCatalogRoute).toBe(false);
    expect(home.normalizedUrl).toBe('/?utm_source=google');
    expect(resolveCatalogCacheControl(home, DEFAULT_CACHE_CONTROL)).toBe(DEFAULT_CACHE_CONTROL);

    const detail = normalizeCatalogRequestUrl('/lancamentos/prime-view?utm_source=partner');
    expect(detail.isCatalogRoute).toBe(false);
    expect(detail.normalizedUrl).toBe('/lancamentos/prime-view?utm_source=partner');
  });

  it('keeps unfiltered /lancamentos clean with default CDN cache control', () => {
    const result = normalizeCatalogRequestUrl('/lancamentos');
    expect(result).toEqual({
      isCatalogRoute: true,
      normalizedUrl: '/lancamentos',
      hasAllowedFilters: false,
      hasFreeTextQuery: false,
      isOversized: false,
    });
    expect(resolveCatalogCacheControl(result, DEFAULT_CACHE_CONTROL)).toBe(DEFAULT_CACHE_CONTROL);
  });

  it('strips unknown tracking keys and preserves allowed catalog params in deterministic order', () => {
    const result = normalizeCatalogRequestUrl(
      '/lancamentos?utm_source=partner&tipologia=2%20quartos&fbclid=abc123&bairro=%20Estoril%20',
    );
    expect(result).toEqual({
      isCatalogRoute: true,
      normalizedUrl: '/lancamentos?bairro=Estoril&tipologia=2+quartos',
      hasAllowedFilters: true,
      hasFreeTextQuery: false,
      isOversized: false,
    });
    expect(resolveCatalogCacheControl(result, DEFAULT_CACHE_CONTROL)).toBe(DEFAULT_CACHE_CONTROL);
  });

  it('preserves structured explorer params (precoMax, metragemMin, vagas, entrega, ordenar, visao) in deterministic order with default CDN cache control', () => {
    const result = normalizeCatalogRequestUrl(
      '/lancamentos?visao=mapa&utm_source=campaign&ordenar=menor-preco&entrega=2029&vagas=com-vaga&metragemMin=50&precoMax=500000&gclid=xyz',
    );
    expect(result).toEqual({
      isCatalogRoute: true,
      normalizedUrl:
        '/lancamentos?precoMax=500000&metragemMin=50&vagas=com-vaga&entrega=2029&ordenar=menor-preco&visao=mapa',
      hasAllowedFilters: true,
      hasFreeTextQuery: false,
      isOversized: false,
    });
    expect(resolveCatalogCacheControl(result, DEFAULT_CACHE_CONTROL)).toBe(DEFAULT_CACHE_CONTROL);
  });

  it('strips tracking-only query strings back to unfiltered /lancamentos', () => {
    const result = normalizeCatalogRequestUrl(
      '/lancamentos?utm_source=google&utm_medium=cpc&gclid=123',
    );
    expect(result).toEqual({
      isCatalogRoute: true,
      normalizedUrl: '/lancamentos',
      hasAllowedFilters: false,
      hasFreeTextQuery: false,
      isOversized: false,
    });
    expect(resolveCatalogCacheControl(result, DEFAULT_CACHE_CONTROL)).toBe(DEFAULT_CACHE_CONTROL);
  });

  it('trims whitespace, collapses internal spaces, ignores empty values, and uses bounded cache for free-text q', () => {
    const result = normalizeCatalogRequestUrl(
      '/lancamentos?q=%20%20Prime%20%20%20View%20&bairro=%20%20&objetivo=morar',
    );
    expect(result).toEqual({
      isCatalogRoute: true,
      normalizedUrl: '/lancamentos?q=Prime+View&objetivo=morar',
      hasAllowedFilters: true,
      hasFreeTextQuery: true,
      isOversized: false,
    });
    expect(resolveCatalogCacheControl(result, DEFAULT_CACHE_CONTROL)).toBe(
      SSR_CATALOG_SEARCH_CACHE_CONTROL,
    );
  });

  it('picks the first non-empty value when an allowed parameter is repeated', () => {
    const result = normalizeCatalogRequestUrl('/lancamentos?q=%20&q=Estoril&q=Buritis');
    expect(result.normalizedUrl).toBe('/lancamentos?q=Estoril');
    expect(result.hasFreeTextQuery).toBe(true);
  });

  it('caps oversized parameter values and returns private, no-store cache control', () => {
    const oversizedValue = 'a'.repeat(MAX_CATALOG_QUERY_VALUE_LENGTH + 25);
    const result = normalizeCatalogRequestUrl(`/lancamentos?q=${oversizedValue}`);

    expect(result.isCatalogRoute).toBe(true);
    expect(result.isOversized).toBe(true);
    expect(result.normalizedUrl).toBe(
      `/lancamentos?q=${'a'.repeat(MAX_CATALOG_QUERY_VALUE_LENGTH)}`,
    );
    expect(resolveCatalogCacheControl(result, DEFAULT_CACHE_CONTROL)).toBe(
      SSR_CATALOG_NO_STORE_CACHE_CONTROL,
    );
  });

  it('marks excessively long raw query strings as oversized and returns private, no-store', () => {
    const noise = 'x'.repeat(600);
    const result = normalizeCatalogRequestUrl(`/lancamentos?tipologia=2%20quartos&utm=${noise}`);

    expect(result.isOversized).toBe(true);
    expect(result.normalizedUrl).toBe('/lancamentos?tipologia=2+quartos');
    expect(resolveCatalogCacheControl(result, DEFAULT_CACHE_CONTROL)).toBe(
      SSR_CATALOG_NO_STORE_CACHE_CONTROL,
    );
  });
});
