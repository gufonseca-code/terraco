import { Injector, PLATFORM_ID, TransferState, runInInjectionContext } from '@angular/core';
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
import { buildSitemapXml } from './sitemap-builder';

export { buildSitemapXml, formatLastMod } from './sitemap-builder';

export const DEFAULT_SITEMAP_CACHE_TTL_MS = 300_000;

export interface GenerateSitemapOptions {
  serverLaunchesReader?: ServerLaunchesReader;
  serverBairrosReader?: ServerBairrosReader;
  firebaseConfig?: FirebaseEnvironmentConfig;
  defaultLastMod?: string;
}

export interface CachedSitemapOptions extends GenerateSitemapOptions {
  ttlMs?: number;
  now?: () => number;
}

interface CachedSitemapEntry {
  xml: string;
  expiresAt: number;
}

const sitemapCache = new Map<string, CachedSitemapEntry>();
const sitemapInFlight = new Map<string, Promise<string>>();
let sitemapCacheGeneration = 0;

export function clearSitemapCache(): void {
  sitemapCacheGeneration += 1;
  sitemapCache.clear();
  sitemapInFlight.clear();
}

/**
 * Loads published launches and bairros via the same Angular services used by
 * server prerendering (`LancamentosService` and `BairrosService`) and builds
 * the sitemap XML.
 */
export async function generateSitemapXml(
  siteUrl: string,
  options?: GenerateSitemapOptions,
): Promise<string> {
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
    return buildSitemapXml(
      siteUrl,
      lancamentos,
      bairros,
      options?.defaultLastMod ? { defaultLastMod: options.defaultLastMod } : undefined,
    );
  } finally {
    (injector as { destroy?: () => void }).destroy?.();
  }
}

/**
 * Process-level TTL-cached and single-flight coalesced wrapper around
 * `generateSitemapXml`, keyed by normalized origin.
 */
export async function getCachedSitemapXml(
  siteUrl: string,
  options?: CachedSitemapOptions,
): Promise<string> {
  const ttlMs = options?.ttlMs ?? DEFAULT_SITEMAP_CACHE_TTL_MS;
  const now = options?.now ?? Date.now;
  const originKey = siteUrl.replace(/\/+$/, '');
  const currentTime = now();

  if (ttlMs > 0) {
    const cached = sitemapCache.get(originKey);
    if (cached) {
      if (cached.expiresAt > currentTime) {
        return cached.xml;
      }
      sitemapCache.delete(originKey);
    }
  }

  const existingInFlight = sitemapInFlight.get(originKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const generation = sitemapCacheGeneration;
  const generateOptions: GenerateSitemapOptions | undefined =
    options?.serverLaunchesReader ||
    options?.serverBairrosReader ||
    options?.firebaseConfig ||
    options?.defaultLastMod
      ? {
          serverLaunchesReader: options.serverLaunchesReader,
          serverBairrosReader: options.serverBairrosReader,
          firebaseConfig: options.firebaseConfig,
          defaultLastMod: options.defaultLastMod,
        }
      : undefined;

  const request = generateSitemapXml(originKey, generateOptions)
    .then((xml) => {
      if (ttlMs > 0 && sitemapCacheGeneration === generation) {
        sitemapCache.set(originKey, {
          xml,
          expiresAt: now() + ttlMs,
        });
      }
      return xml;
    })
    .finally(() => {
      if (sitemapInFlight.get(originKey) === request) {
        sitemapInFlight.delete(originKey);
      }
    });

  sitemapInFlight.set(originKey, request);
  return request;
}
