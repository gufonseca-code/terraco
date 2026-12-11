import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import type { ServerBairrosReader } from './bairros.service';
import { LANCAMENTOS } from './lancamentos.data';
import type { Lancamento } from './lancamentos.helpers';
import type { ServerLaunchesReader } from './lancamentos.service';
import { type LlmsArtifacts, buildLlmsArtifacts } from './llms-builder';
import { createServerBairrosReader } from './server-bairros.reader';
import { createServerLaunchesReader } from './server-launches.reader';

export {
  buildBairroMarkdown,
  buildBairrosIndexMarkdown,
  buildComparisonMarkdown,
  buildHomeMarkdown,
  buildLancamentosIndexMarkdown,
  buildLaunchMarkdown,
  buildLegalMarkdown,
  buildLlmsArtifacts,
  buildLlmsFullMarkdown,
  buildLlmsIndexMarkdown,
  computeCatalogLastModified,
  formatCurrencyBrlPlain,
  type BuildLlmsArtifactsOptions,
  type LlmsArtifacts,
} from './llms-builder';

export const DEFAULT_LLMS_CACHE_TTL_MS = 300_000;

export interface GenerateLlmsOptions {
  readonly serverLaunchesReader?: ServerLaunchesReader;
  readonly serverBairrosReader?: ServerBairrosReader;
  readonly now?: () => number;
}

export interface CachedLlmsOptions extends GenerateLlmsOptions {
  readonly ttlMs?: number;
}

interface CachedLlmsEntry {
  readonly artifacts: LlmsArtifacts;
  readonly expiresAt: number;
}

const llmsCache = new Map<string, CachedLlmsEntry>();
const llmsInFlight = new Map<string, Promise<LlmsArtifacts>>();
let llmsCacheGeneration = 0;

export function clearLlmsCache(): void {
  llmsCacheGeneration += 1;
  llmsCache.clear();
  llmsInFlight.clear();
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
 * Loads full `Lancamento` and `BairroGuide` lists via `createServerLaunchesReader()`
 * and `createServerBairrosReader()`, falling back to static `LANCAMENTOS` and
 * `BAIRROS_BH` when Firestore is unavailable or returns empty results.
 */
export async function generateLlmsArtifacts(
  siteUrl: string,
  options?: GenerateLlmsOptions,
): Promise<LlmsArtifacts> {
  const launchesReader = options?.serverLaunchesReader ?? createServerLaunchesReader();
  const bairrosReader = options?.serverBairrosReader ?? createServerBairrosReader();
  const now = options?.now ?? Date.now;

  const [lancamentos, bairros] = await Promise.all([
    loadLaunchesWithFallback(launchesReader),
    loadBairrosWithFallback(bairrosReader),
  ]);

  return buildLlmsArtifacts(siteUrl, lancamentos, bairros, {
    fallbackLastModified: new Date(now()),
  });
}

/**
 * Process-level TTL-cached and single-flight coalesced wrapper around
 * `generateLlmsArtifacts`, keyed by normalized origin.
 */
export async function getCachedLlmsArtifacts(
  siteUrl: string,
  options?: CachedLlmsOptions,
): Promise<LlmsArtifacts> {
  const ttlMs = options?.ttlMs ?? DEFAULT_LLMS_CACHE_TTL_MS;
  const now = options?.now ?? Date.now;
  const originKey = siteUrl.replace(/\/+$/, '');
  const currentTime = now();

  if (ttlMs > 0) {
    const cached = llmsCache.get(originKey);
    if (cached) {
      if (cached.expiresAt > currentTime) {
        return cached.artifacts;
      }
      llmsCache.delete(originKey);
    }
  }

  const existingInFlight = llmsInFlight.get(originKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const generation = llmsCacheGeneration;
  const generateOptions: GenerateLlmsOptions | undefined =
    options?.serverLaunchesReader || options?.serverBairrosReader || options?.now
      ? {
          serverLaunchesReader: options.serverLaunchesReader,
          serverBairrosReader: options.serverBairrosReader,
          now: options.now,
        }
      : undefined;

  const request = generateLlmsArtifacts(originKey, generateOptions)
    .then((artifacts) => {
      if (ttlMs > 0 && llmsCacheGeneration === generation) {
        llmsCache.set(originKey, {
          artifacts,
          expiresAt: now() + ttlMs,
        });
      }
      return artifacts;
    })
    .finally(() => {
      if (llmsInFlight.get(originKey) === request) {
        llmsInFlight.delete(originKey);
      }
    });

  llmsInFlight.set(originKey, request);
  return request;
}
