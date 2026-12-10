import { Injector, PLATFORM_ID, TransferState, runInInjectionContext } from '@angular/core';
import { type AiDiscoveryArtifacts, buildAiDiscoveryArtifacts } from './ai-discovery-builder';
import { BairrosService, SERVER_BAIRROS_READER, type ServerBairrosReader } from './bairros.service';
import { FirebaseService } from './firebase.service';
import {
  LancamentosService,
  SERVER_LAUNCHES_READER,
  type ServerLaunchesReader,
} from './lancamentos.service';
import { createServerBairrosReader } from './server-bairros.reader';
import { createServerLaunchesReader } from './server-launches.reader';
import {
  DEFAULT_FIREBASE_CONFIG,
  FIREBASE_CONFIG,
  type FirebaseEnvironmentConfig,
  resolveFirebaseEnvConfig,
} from './site.config';

export {
  ARD_SPEC_VERSION,
  buildAiDiscoveryArtifacts,
  buildArdManifest,
  buildLlmsTxt,
  type AiDiscoveryArtifacts,
  type ArdEntry,
  type ArdManifest,
} from './ai-discovery-builder';

export const DEFAULT_AI_DISCOVERY_CACHE_TTL_MS = 300_000;

export interface GenerateAiDiscoveryOptions {
  serverLaunchesReader?: ServerLaunchesReader;
  serverBairrosReader?: ServerBairrosReader;
  firebaseConfig?: FirebaseEnvironmentConfig;
}

export interface CachedAiDiscoveryOptions extends GenerateAiDiscoveryOptions {
  ttlMs?: number;
  now?: () => number;
}

interface CachedAiDiscoveryEntry {
  artifacts: AiDiscoveryArtifacts;
  expiresAt: number;
}

const aiDiscoveryCache = new Map<string, CachedAiDiscoveryEntry>();
const aiDiscoveryInFlight = new Map<string, Promise<AiDiscoveryArtifacts>>();
let aiDiscoveryCacheGeneration = 0;

export function clearAiDiscoveryCache(): void {
  aiDiscoveryCacheGeneration += 1;
  aiDiscoveryCache.clear();
  aiDiscoveryInFlight.clear();
}

/**
 * Loads published launches and bairros via the same Angular services used by
 * server prerendering (`LancamentosService` and `BairrosService`) and builds
 * the ARD JSON manifest and `/llms.txt` index.
 */
export async function generateAiDiscovery(
  siteUrl: string,
  options?: GenerateAiDiscoveryOptions,
): Promise<AiDiscoveryArtifacts> {
  const injector = Injector.create({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      { provide: TransferState, useFactory: () => new TransferState() },
      {
        provide: FIREBASE_CONFIG,
        useFactory: () =>
          options?.firebaseConfig ?? resolveFirebaseEnvConfig(DEFAULT_FIREBASE_CONFIG),
      },
      {
        provide: SERVER_LAUNCHES_READER,
        useFactory: () => options?.serverLaunchesReader ?? createServerLaunchesReader(),
      },
      {
        provide: SERVER_BAIRROS_READER,
        useFactory: () => options?.serverBairrosReader ?? createServerBairrosReader(),
      },
      {
        provide: FirebaseService,
        useFactory: () => runInInjectionContext(injector, () => new FirebaseService()),
      },
      {
        provide: LancamentosService,
        useFactory: () => runInInjectionContext(injector, () => new LancamentosService()),
      },
      {
        provide: BairrosService,
        useFactory: () => runInInjectionContext(injector, () => new BairrosService()),
      },
    ],
  });

  try {
    const lancamentosService = injector.get(LancamentosService);
    const bairrosService = injector.get(BairrosService);
    const [lancamentos, bairros] = await Promise.all([
      lancamentosService.loadLancamentos(),
      bairrosService.loadBairros(),
    ]);
    return buildAiDiscoveryArtifacts(siteUrl, lancamentos, bairros);
  } finally {
    (injector as { destroy?: () => void }).destroy?.();
  }
}

/**
 * Process-level TTL-cached and single-flight coalesced wrapper around
 * `generateAiDiscovery`, keyed by normalized origin.
 */
export async function getCachedAiDiscovery(
  siteUrl: string,
  options?: CachedAiDiscoveryOptions,
): Promise<AiDiscoveryArtifacts> {
  const ttlMs = options?.ttlMs ?? DEFAULT_AI_DISCOVERY_CACHE_TTL_MS;
  const now = options?.now ?? Date.now;
  const originKey = siteUrl.replace(/\/+$/, '');
  const currentTime = now();

  if (ttlMs > 0) {
    const cached = aiDiscoveryCache.get(originKey);
    if (cached) {
      if (cached.expiresAt > currentTime) {
        return cached.artifacts;
      }
      aiDiscoveryCache.delete(originKey);
    }
  }

  const existingInFlight = aiDiscoveryInFlight.get(originKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const generation = aiDiscoveryCacheGeneration;
  const generateOptions: GenerateAiDiscoveryOptions | undefined =
    options?.serverLaunchesReader || options?.serverBairrosReader || options?.firebaseConfig
      ? {
          serverLaunchesReader: options.serverLaunchesReader,
          serverBairrosReader: options.serverBairrosReader,
          firebaseConfig: options.firebaseConfig,
        }
      : undefined;

  const request = generateAiDiscovery(originKey, generateOptions)
    .then((artifacts) => {
      if (ttlMs > 0 && aiDiscoveryCacheGeneration === generation) {
        aiDiscoveryCache.set(originKey, {
          artifacts,
          expiresAt: now() + ttlMs,
        });
      }
      return artifacts;
    })
    .finally(() => {
      if (aiDiscoveryInFlight.get(originKey) === request) {
        aiDiscoveryInFlight.delete(originKey);
      }
    });

  aiDiscoveryInFlight.set(originKey, request);
  return request;
}
