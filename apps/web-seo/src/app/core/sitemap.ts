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

export interface GenerateSitemapOptions {
  serverLaunchesReader?: ServerLaunchesReader;
  serverBairrosReader?: ServerBairrosReader;
  firebaseConfig?: FirebaseEnvironmentConfig;
  defaultLastMod?: string;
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
