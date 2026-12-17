import { Injectable, signal } from '@angular/core';
import {
  type BairroGuide,
  type BairroListSummary,
  BAIRROS_BH,
  toBairroListSummary,
} from './bairros.data';

@Injectable({ providedIn: 'root' })
export class BairrosService {
  readonly isLoadingDetail = signal<boolean>(false);

  private readonly publishedBairros: BairroGuide[] = BAIRROS_BH.filter(
    (item) => item.published !== false,
  ).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  private readonly bairroSummaries: BairroListSummary[] =
    this.publishedBairros.map(toBairroListSummary);

  readonly bairros = signal<BairroListSummary[]>(this.bairroSummaries);

  loadBairros(): Promise<BairroListSummary[]> {
    return Promise.resolve(this.bairroSummaries);
  }

  /**
   * Returns full published neighborhood records from the static repository catalog
   * (including `updatedAt` and `published`) for server-side sitemap generation.
   */
  loadFullBairros(): Promise<BairroGuide[]> {
    return Promise.resolve(this.publishedBairros);
  }

  loadBySlug(slug: string): Promise<BairroGuide | undefined> {
    return Promise.resolve(this.getBySlug(slug));
  }

  getBySlug(slug: string): BairroGuide | undefined {
    const normalized = slug.trim().toLowerCase();
    if (!normalized) {
      return undefined;
    }
    return this.publishedBairros.find((item) => item.slug === normalized);
  }
}
