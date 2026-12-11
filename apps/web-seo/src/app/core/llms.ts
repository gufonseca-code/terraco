import { type LlmsArtifacts, buildLlmsArtifacts } from './llms-builder';
import {
  DEFAULT_DISCOVERY_CACHE_TTL_MS,
  clearDiscoveryCache,
  getCachedDiscoveryBundle,
  loadServerDiscoveryCatalog,
  type CachedServerDiscoveryOptions,
  type ServerDiscoveryLoaderOptions,
} from './server-discovery-cache';

export {
  buildBairroMarkdown,
  buildLaunchMarkdown,
  buildLlmsArtifacts,
  buildLlmsFullMarkdown,
  buildLlmsIndexMarkdown,
  computeCatalogLastModified,
  formatCurrencyBrlPlain,
  type BuildLlmsArtifactsOptions,
  type LlmsArtifacts,
} from './llms-builder';

export const DEFAULT_LLMS_CACHE_TTL_MS = DEFAULT_DISCOVERY_CACHE_TTL_MS;

export type GenerateLlmsOptions = ServerDiscoveryLoaderOptions;

export type CachedLlmsOptions = CachedServerDiscoveryOptions;

export function clearLlmsCache(): void {
  clearDiscoveryCache();
}

/**
 * Loads full `Lancamento` and `BairroGuide` lists via `createServerLaunchesReader()`
 * and `createServerBairrosReader()`, falling back to static `LANCAMENTOS` and
 * `BAIRROS_BH` when Firestore is unavailable or returns empty results.
 */
export async function generateLlmsArtifacts(
  siteUrl: string,
  options?: GenerateLlmsOptions,
): Promise<LlmsArtifacts> {
  const now = options?.now ?? Date.now;
  const { lancamentos, bairros } = await loadServerDiscoveryCatalog(options);

  return buildLlmsArtifacts(siteUrl, lancamentos, bairros, {
    fallbackLastModified: new Date(now()),
  });
}

/**
 * Process-level TTL-cached and single-flight coalesced wrapper around
 * `generateLlmsArtifacts`, sharing the unified discovery cache keyed by
 * normalized origin.
 */
export async function getCachedLlmsArtifacts(
  siteUrl: string,
  options?: CachedLlmsOptions,
): Promise<LlmsArtifacts> {
  const bundle = await getCachedDiscoveryBundle(siteUrl, options);
  return bundle.llms;
}
