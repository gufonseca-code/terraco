import {
  type BrowserReadPolicy,
  type CatalogItemBase,
  FirestoreCatalogRepository,
  type FirestoreCatalogRepositoryConfig,
  type ServerCatalogReader,
} from './firestore-catalog.repository';

export type { CatalogItemBase, ServerCatalogReader };
export type CatalogBrowserStrategy = BrowserReadPolicy;

export interface CatalogStoreConfig<
  TFull extends CatalogItemBase,
  TSummary extends { slug: string },
> extends Omit<FirestoreCatalogRepositoryConfig<TFull, TSummary>, 'browserReadPolicy'> {
  browserStrategy: CatalogBrowserStrategy;
}

/**
 * Backward-compatible alias for `FirestoreCatalogRepository`.
 */
export class CatalogStore<
  TFull extends CatalogItemBase,
  TSummary extends { slug: string },
> extends FirestoreCatalogRepository<TFull, TSummary> {
  constructor(config: CatalogStoreConfig<TFull, TSummary>) {
    super({
      ...config,
      browserReadPolicy: config.browserStrategy,
    });
  }
}
