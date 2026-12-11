import { type AiDiscoveryArtifacts, buildAiDiscoveryArtifacts } from './ai-discovery-builder';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import type { ServerBairrosReader } from './bairros.service';
import { LANCAMENTOS } from './lancamentos.data';
import type { Lancamento } from './lancamentos.helpers';
import type { ServerLaunchesReader } from './lancamentos.service';
import { type LlmsArtifacts, buildLlmsArtifacts } from './llms-builder';
import { createServerBairrosReader } from './server-bairros.reader';
import { createServerLaunchesReader } from './server-launches.reader';

export const DEFAULT_DISCOVERY_CACHE_TTL_MS = 300_000;

export interface ServerDiscoveryLoaderOptions {
  readonly serverLaunchesReader?: ServerLaunchesReader;
  readonly serverBairrosReader?: ServerBairrosReader;
  readonly now?: () => number;
}

export interface CachedServerDiscoveryOptions extends ServerDiscoveryLoaderOptions {
  readonly ttlMs?: number;
}

export interface ServerDiscoveryCatalog {
  readonly lancamentos: readonly Lancamento[];
  readonly bairros: readonly BairroGuide[];
}

export interface DiscoveryBundle {
  readonly llms: LlmsArtifacts;
  readonly aiDiscovery: AiDiscoveryArtifacts;
}

interface CachedDiscoveryEntry {
  readonly bundle: DiscoveryBundle;
  readonly expiresAt: number;
}

const discoveryCache = new Map<string, CachedDiscoveryEntry>();
const discoveryInFlight = new Map<string, Promise<DiscoveryBundle>>();
let discoveryCacheGeneration = 0;

export function clearDiscoveryCache(): void {
  discoveryCacheGeneration += 1;
  discoveryCache.clear();
  discoveryInFlight.clear();
}

async function loadLaunchesWithFallback(
  reader: ServerLaunchesReader,
): Promise<readonly Lancamento[]> {
  try {
    const launches = await reader.loadList();
    if (launches.length > 0) {
      return launches;
    }
  } catch {
    // Fall back to bundled static catalog when Firestore is unavailable.
  }
  return LANCAMENTOS;
}

async function loadBairrosWithFallback(
  reader: ServerBairrosReader,
): Promise<readonly BairroGuide[]> {
  try {
    const bairros = await reader.loadList();
    if (bairros.length > 0) {
      return bairros;
    }
  } catch {
    // Fall back to bundled static catalog when Firestore is unavailable.
  }
  return BAIRROS_BH;
}

/**
 * Loads full `Lancamento` and `BairroGuide` lists directly via server readers
 * (without creating an Angular `Injector`), falling back to static `LANCAMENTOS`
 * and `BAIRROS_BH` when Firestore is unavailable or returns empty arrays.
 */
export async function loadServerDiscoveryCatalog(
  options?: ServerDiscoveryLoaderOptions,
): Promise<ServerDiscoveryCatalog> {
  const launchesReader = options?.serverLaunchesReader ?? createServerLaunchesReader();
  const bairrosReader = options?.serverBairrosReader ?? createServerBairrosReader();

  const [lancamentos, bairros] = await Promise.all([
    loadLaunchesWithFallback(launchesReader),
    loadBairrosWithFallback(bairrosReader),
  ]);

  return { lancamentos, bairros };
}

async function generateDiscoveryBundle(
  siteUrl: string,
  options?: ServerDiscoveryLoaderOptions,
): Promise<DiscoveryBundle> {
  const now = options?.now ?? Date.now;
  const { lancamentos, bairros } = await loadServerDiscoveryCatalog(options);
  const llms = buildLlmsArtifacts(siteUrl, lancamentos, bairros, {
    fallbackLastModified: new Date(now()),
  });
  const aiDiscovery = buildAiDiscoveryArtifacts(siteUrl, lancamentos, bairros, {
    lastModified: llms.lastModified,
  });
  return { llms, aiDiscovery };
}

/**
 * Process-level TTL-cached and single-flight coalesced loader shared by
 * `/llms.txt`, `/llms-full.txt`, per-item `.md` routes, `/.well-known/ard.json`,
 * and `/.well-known/ai-catalog.json`, keyed by normalized origin.
 */
export async function getCachedDiscoveryBundle(
  siteUrl: string,
  options?: CachedServerDiscoveryOptions,
): Promise<DiscoveryBundle> {
  const ttlMs = options?.ttlMs ?? DEFAULT_DISCOVERY_CACHE_TTL_MS;
  const now = options?.now ?? Date.now;
  const originKey = siteUrl.replace(/\/+$/, '');
  const currentTime = now();

  if (ttlMs > 0) {
    const cached = discoveryCache.get(originKey);
    if (cached) {
      if (cached.expiresAt > currentTime) {
        return cached.bundle;
      }
      discoveryCache.delete(originKey);
    }
  }

  const existingInFlight = discoveryInFlight.get(originKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const generation = discoveryCacheGeneration;
  const loaderOptions: ServerDiscoveryLoaderOptions | undefined =
    options?.serverLaunchesReader || options?.serverBairrosReader || options?.now
      ? {
          serverLaunchesReader: options.serverLaunchesReader,
          serverBairrosReader: options.serverBairrosReader,
          now: options.now,
        }
      : undefined;

  const request = generateDiscoveryBundle(originKey, loaderOptions)
    .then((bundle) => {
      if (ttlMs > 0 && discoveryCacheGeneration === generation) {
        discoveryCache.set(originKey, {
          bundle,
          expiresAt: now() + ttlMs,
        });
      }
      return bundle;
    })
    .finally(() => {
      if (discoveryInFlight.get(originKey) === request) {
        discoveryInFlight.delete(originKey);
      }
    });

  discoveryInFlight.set(originKey, request);
  return request;
}
