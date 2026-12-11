import { type AiDiscoveryArtifacts, buildAiDiscoveryArtifacts } from './ai-discovery-builder';
import { computeCatalogLastModified } from './llms-builder';
import {
  DEFAULT_DISCOVERY_CACHE_TTL_MS,
  clearDiscoveryCache,
  getCachedDiscoveryBundle,
  loadServerDiscoveryCatalog,
  type CachedServerDiscoveryOptions,
  type ServerDiscoveryLoaderOptions,
} from './server-discovery-cache';

export {
  ARD_CATALOG_QUERY_PARAMETERS,
  ARD_SPEC_VERSION,
  buildAiDiscoveryArtifacts,
  buildArdManifest,
  type AiDiscoveryArtifacts,
  type ArdContentNegotiation,
  type ArdEntry,
  type ArdManifest,
  type BuildAiDiscoveryArtifactsOptions,
} from './ai-discovery-builder';

export const DEFAULT_AI_DISCOVERY_CACHE_TTL_MS = DEFAULT_DISCOVERY_CACHE_TTL_MS;

export type GenerateAiDiscoveryOptions = ServerDiscoveryLoaderOptions;

export type CachedAiDiscoveryOptions = CachedServerDiscoveryOptions;

export function clearAiDiscoveryCache(): void {
  clearDiscoveryCache();
}

/**
 * Loads published launches and bairros directly via server readers (without
 * creating an Angular `Injector`) and builds the ARD JSON manifest and
 * `Last-Modified` metadata.
 */
export async function generateAiDiscovery(
  siteUrl: string,
  options?: GenerateAiDiscoveryOptions,
): Promise<AiDiscoveryArtifacts> {
  const now = options?.now ?? Date.now;
  const { lancamentos, bairros } = await loadServerDiscoveryCatalog(options);
  const lastModified = computeCatalogLastModified(lancamentos, bairros, new Date(now()));

  return buildAiDiscoveryArtifacts(siteUrl, lancamentos, bairros, { lastModified });
}

/**
 * Process-level TTL-cached and single-flight coalesced wrapper around
 * `generateAiDiscovery`, sharing the unified discovery cache keyed by
 * normalized origin.
 */
export async function getCachedAiDiscovery(
  siteUrl: string,
  options?: CachedAiDiscoveryOptions,
): Promise<AiDiscoveryArtifacts> {
  const bundle = await getCachedDiscoveryBundle(siteUrl, options);
  return bundle.aiDiscovery;
}
