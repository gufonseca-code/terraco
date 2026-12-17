import { Injector, runInInjectionContext } from '@angular/core';
import { BairrosService } from './bairros.service';
import { LancamentosService } from './lancamentos.service';
import { buildSitemapXml } from './sitemap-builder';

export { buildSitemapXml, formatLastMod } from './sitemap-builder';

/**
 * Loads published launches and bairros via `LancamentosService` and `BairrosService`
 * from the static repository catalog and builds the sitemap XML.
 */
export async function generateSitemapXml(siteUrl: string): Promise<string> {
  const injector = Injector.create({
    providers: [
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
      lancamentosService.loadFullLancamentos(),
      bairrosService.loadFullBairros(),
    ]);
    return buildSitemapXml(siteUrl, lancamentos, bairros);
  } finally {
    (injector as { destroy?: () => void }).destroy?.();
  }
}
