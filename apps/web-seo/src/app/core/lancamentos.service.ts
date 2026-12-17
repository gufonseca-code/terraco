import { Injectable, computed, signal } from '@angular/core';
import {
  type Lancamento,
  type LancamentoListSummary,
  type LaunchSortOrder,
  type PriceTierFilter,
  LANCAMENTOS,
  QUICK_NEIGHBORHOODS,
  filterLancamentos,
  normalizeLaunchSortOrder,
  normalizeObjetivoFilter,
  normalizePriceTierFilter,
  toLancamentoListSummary,
} from './lancamentos.data';

@Injectable({ providedIn: 'root' })
export class LancamentosService {
  readonly isLoadingList = signal<boolean>(false);
  readonly isLoadingDetail = signal<boolean>(false);

  private readonly publishedLancamentos: Lancamento[] = LANCAMENTOS.filter(
    (item) => item.published !== false,
  ).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  private readonly lancamentoSummaries: LancamentoListSummary[] =
    this.publishedLancamentos.map(toLancamentoListSummary);

  readonly lancamentos = signal<LancamentoListSummary[]>(this.lancamentoSummaries);
  readonly searchQuery = signal<string>('');
  readonly bairroFilter = signal<string>('Todos');
  readonly activeFilter = signal<string>('Todos');
  readonly tipologiaFilter = signal<string>('Todas');
  readonly objetivoFilter = signal<string | null>(null);
  readonly priceRangeFilter = signal<PriceTierFilter>('all');
  readonly sortOrder = signal<LaunchSortOrder>('relevancia');

  readonly quickNeighborhoods = computed<string[]>(() => {
    const items = this.lancamentos();
    if (items.length === 0) {
      return QUICK_NEIGHBORHOODS;
    }
    return Array.from(new Set(items.map((item) => item.bairro.trim()).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, 'pt-BR'),
    );
  });

  readonly filteredLancamentos = computed(() =>
    filterLancamentos(
      this.searchQuery(),
      this.activeFilter(),
      this.lancamentos(),
      this.tipologiaFilter(),
      this.objetivoFilter(),
      this.bairroFilter(),
      this.priceRangeFilter(),
      this.sortOrder(),
    ),
  );

  /**
   * Returns published launch summaries from the static repository catalog.
   */
  loadLancamentos(): Promise<LancamentoListSummary[]> {
    return Promise.resolve(this.lancamentoSummaries);
  }

  /**
   * Returns full published launch records from the static repository catalog
   * (including `updatedAt` and `published`) for server-side sitemap generation.
   */
  loadFullLancamentos(): Promise<Lancamento[]> {
    return Promise.resolve(this.publishedLancamentos);
  }

  /**
   * Resolves a single published launch by slug from the static repository catalog.
   */
  loadBySlug(slug: string): Promise<Lancamento | undefined> {
    return Promise.resolve(this.getBySlug(slug));
  }

  setSearchQuery(q: string): void {
    this.searchQuery.set(q);
  }

  setBairroFilter(bairro: string): void {
    const normalized = bairro.trim();
    this.bairroFilter.set(normalized.length > 0 ? normalized : 'Todos');
  }

  setActiveFilter(filter: string): void {
    const normalized = filter.trim();
    this.activeFilter.set(normalized.length > 0 ? normalized : 'Todos');
  }

  setTipologiaFilter(tipologia: string): void {
    this.tipologiaFilter.set(tipologia || 'Todas');
  }

  setObjetivoFilter(objetivo: string | null): void {
    this.objetivoFilter.set(normalizeObjetivoFilter(objetivo));
  }

  setPriceRangeFilter(priceTier: string | null | undefined): void {
    this.priceRangeFilter.set(normalizePriceTierFilter(priceTier));
  }

  setSortOrder(order: string | null | undefined): void {
    this.sortOrder.set(normalizeLaunchSortOrder(order));
  }

  getBySlug(slug: string): Lancamento | undefined {
    const normalized = slug.trim();
    if (!normalized) {
      return undefined;
    }
    return this.publishedLancamentos.find((item) => item.slug === normalized);
  }
}
