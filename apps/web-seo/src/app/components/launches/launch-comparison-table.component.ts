import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { type Lancamento } from '../../core';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import {
  type ComparisonRowKey,
  computeComparisonRowDifferences,
  formatComparisonPrice,
  formatComparisonPricePerSqm,
  formatComparisonValue,
  getLaunchHighlights,
  getLaunchMinimumDownPayment,
  getLaunchSpecialConditions,
  hasExplicitPricePerSqm,
} from './launch-comparison.utils';

export {
  type ComparisonRowKey,
  formatComparisonPrice,
  formatComparisonPricePerSqm,
  formatComparisonValue,
  getLaunchHighlights,
  getLaunchMinimumDownPayment,
  getLaunchSpecialConditions,
  hasExplicitPricePerSqm,
};

const EMPTY_HYDRATING_SLUGS: ReadonlySet<string> = new Set();

export type ComparisonTableLayout = 'desktop' | 'mobile-pair';

@Component({
  selector: 'app-launch-comparison-table',
  imports: [RouterLink, M3ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-comparison-table.component.html',
})
export class LaunchComparisonTableComponent {
  private readonly document = inject(DOCUMENT);

  readonly launches = input.required<readonly Lancamento[]>();
  readonly hydratingSlugs = input<ReadonlySet<string>>(EMPTY_HYDRATING_SLUGS);
  readonly layout = input<ComparisonTableLayout>('desktop');
  readonly ariaLabelledBy = input<string | null>(null);
  readonly stickyBgClass = input<string>('bg-canvas');
  readonly removeLabel = input<string>('Remover');
  readonly removeAriaSuffix = input<string>('do comparativo');

  readonly removeRequested = output<{ readonly slug: string; readonly index: number }>();
  readonly launchNavigated = output<string>();
  readonly paginationBoundaryReached = output<'prev' | 'next'>();
  readonly statusAnnouncement = output<string>();

  readonly highlightDifferencesOnly = signal<boolean>(false);

  private readonly prevMobilePairButtonRef =
    viewChild<ElementRef<HTMLButtonElement>>('prevMobilePairButton');
  private readonly nextMobilePairButtonRef =
    viewChild<ElementRef<HTMLButtonElement>>('nextMobilePairButton');
  private readonly removeButtonRefs = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');

  readonly isMobilePairLayout = computed(() => this.layout() === 'mobile-pair');

  readonly mobileStartIndex = linkedSignal<number, number>({
    source: () => this.launches().length,
    computation: (count, previous) => {
      const maxStart = Math.max(0, count - 2);
      const prev = previous?.value ?? 0;
      return Math.min(Math.max(0, prev), maxStart);
    },
  });

  readonly displayedLaunches = computed<readonly Lancamento[]>(() => {
    const items = this.launches();
    if (!this.isMobilePairLayout() || items.length <= 2) {
      return items;
    }
    const start = this.mobileStartIndex();
    return items.slice(start, start + 2);
  });

  readonly hasMobilePagination = computed(
    () => this.isMobilePairLayout() && this.launches().length > 2,
  );
  readonly canGoPrevMobilePair = computed(() => this.mobileStartIndex() > 0);
  readonly canGoNextMobilePair = computed(
    () => this.mobileStartIndex() + 2 < this.launches().length,
  );

  readonly mobileRangeLabel = computed(() => {
    const count = this.launches().length;
    const start = this.mobileStartIndex() + 1;
    const end = Math.min(count, this.mobileStartIndex() + 2);
    return `${start}–${end} de ${count}`;
  });

  readonly canToggleDifferences = computed(() => this.displayedLaunches().length >= 2);

  readonly isDifferencesOnlyActive = computed(
    () => this.canToggleDifferences() && this.highlightDifferencesOnly(),
  );

  readonly hasAnySpecialConditions = computed(() =>
    this.displayedLaunches().some((launch) => this.getCondicoesEspeciais(launch).length > 0),
  );

  readonly isAnyHydrating = computed(() =>
    this.displayedLaunches().some((launch) => this.hydratingSlugs().has(launch.slug)),
  );

  readonly showSpecialConditionsRow = computed(
    () => this.hasAnySpecialConditions() || this.isAnyHydrating(),
  );

  readonly rowDifferences = computed<Record<ComparisonRowKey, boolean>>(() =>
    computeComparisonRowDifferences(this.displayedLaunches(), this.hydratingSlugs()),
  );

  readonly hasAnyVisibleDifference = computed(() => {
    const diffs = this.rowDifferences();
    return (
      diffs.estagio ||
      diffs.quartos ||
      diffs.metragem ||
      diffs.tipologias ||
      diffs.vagas ||
      diffs.entrega ||
      diffs.preco ||
      diffs.precoMetroQuadrado ||
      diffs.entradaMinima ||
      diffs.construtora ||
      (this.showSpecialConditionsRow() && diffs.condicoesEspeciais) ||
      diffs.diferenciais
    );
  });

  readonly stickyToolbarClass = computed(
    () =>
      `sticky left-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5 sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly mobileUtilityBarClass = computed(
    () =>
      `flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-3 py-1.5 ${this.stickyBgClass()}`,
  );

  readonly mobileDiffToggleClass = computed(() => {
    const base =
      'ml-auto inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-pill px-3 text-xs leading-[1.4] font-medium whitespace-nowrap';
    return this.highlightDifferencesOnly()
      ? `${base} terraco-btn terraco-btn-moss bg-brand text-ink-inverse hover:bg-brand-hover`
      : `${base} terraco-m3-tonal-btn bg-surface text-ink hover:bg-surface/80`;
  });

  readonly mobileHeaderRowClass = computed(() => {
    const columnsClass = this.displayedLaunches().length >= 2 ? 'grid-cols-2' : 'grid-cols-1';
    return `sticky top-0 z-20 grid border-b border-border-subtle ${columnsClass} ${this.stickyBgClass()}`;
  });

  readonly stickyThumbnailSpacerClass = computed(
    () => `sticky left-0 z-10 w-36 px-4 pt-4 pb-2 sm:w-44 sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyHeaderCellClass = computed(
    () =>
      `sticky top-0 left-0 z-30 w-36 border-b border-border-subtle px-4 py-3 align-bottom text-[13px] leading-[1.5] font-medium text-ink-muted shadow-[inset_0_-1px_0_var(--color-border-subtle)] sm:w-44 sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyLaunchHeaderCellClass = computed(
    () =>
      `sticky top-0 z-20 min-w-[220px] border-b border-border-subtle px-4 py-3 align-top font-normal shadow-[inset_0_-1px_0_var(--color-border-subtle)] sm:px-5 ${this.stickyBgClass()}`,
  );

  readonly stickyRowHeaderClass = computed(
    () =>
      `sticky left-0 z-10 px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyTallRowHeaderClass = computed(
    () =>
      `sticky left-0 z-10 px-4 py-4 align-top font-medium text-ink-muted sm:px-6 ${this.stickyBgClass()}`,
  );

  toggleHighlightDifferencesOnly(): void {
    const nextActive = !this.highlightDifferencesOnly();
    this.highlightDifferencesOnly.set(nextActive);
    if (!this.canToggleDifferences()) {
      return;
    }
    if (nextActive) {
      this.statusAnnouncement.emit(
        this.hasAnyVisibleDifference()
          ? 'Exibindo somente atributos diferentes entre os lançamentos.'
          : 'Todos os atributos comparados são iguais entre os lançamentos selecionados.',
      );
      return;
    }
    this.statusAnnouncement.emit('Exibindo todos os atributos dos lançamentos.');
  }

  prevMobilePair(): void {
    const current = this.mobileStartIndex();
    const next = Math.max(0, current - 1);
    if (next === current) {
      return;
    }

    const prevButton = this.prevMobilePairButtonRef()?.nativeElement ?? null;
    if (prevButton && this.document.activeElement === prevButton && next === 0) {
      this.paginationBoundaryReached.emit('next');
    }

    this.mobileStartIndex.set(next);
    this.announceMobileRangeChange();
  }

  nextMobilePair(): void {
    const current = this.mobileStartIndex();
    const maxStart = Math.max(0, this.launches().length - 2);
    const next = Math.min(maxStart, current + 1);
    if (next === current) {
      return;
    }

    const nextButton = this.nextMobilePairButtonRef()?.nativeElement ?? null;
    if (nextButton && this.document.activeElement === nextButton && next >= maxStart) {
      this.paginationBoundaryReached.emit('prev');
    }

    this.mobileStartIndex.set(next);
    this.announceMobileRangeChange();
  }

  private announceMobileRangeChange(): void {
    const names = this.displayedLaunches()
      .map((launch) => launch.nome)
      .join(', ');
    this.statusAnnouncement.emit(`Comparando ${this.mobileRangeLabel()}: ${names}.`);
  }

  shouldShowRow(key: ComparisonRowKey): boolean {
    return !this.isDifferencesOnlyActive() || this.rowDifferences()[key];
  }

  isRowHighlighted(key: ComparisonRowKey): boolean {
    return this.isDifferencesOnlyActive() && this.rowDifferences()[key];
  }

  getRowClass(key: ComparisonRowKey): string | null {
    return this.isRowHighlighted(key) ? 'bg-surface/60' : null;
  }

  getMobileRowClass(key: ComparisonRowKey, tall = false): string {
    const columnsClass = this.displayedLaunches().length >= 2 ? 'grid-cols-2' : 'grid-cols-1';
    const paddingClass = tall ? 'px-4 py-3.5' : 'px-4 py-3';
    const highlightClass = this.isRowHighlighted(key)
      ? 'bg-surface/60 border-l-2 border-l-brand'
      : '';
    return `grid ${columnsClass} ${paddingClass} ${highlightClass}`.trim();
  }

  getMobileRowHeaderClass(key: ComparisonRowKey): string {
    const textColor = this.isRowHighlighted(key) ? 'text-ink' : 'text-ink-muted';
    return `col-span-full mb-1.5 text-xs leading-[1.4] font-medium ${textColor}`;
  }

  getStickyRowHeaderClass(key: ComparisonRowKey, tall = false): string {
    const base = tall ? this.stickyTallRowHeaderClass() : this.stickyRowHeaderClass();
    return this.isRowHighlighted(key) ? `${base} border-l-2 border-brand text-ink` : base;
  }

  getRemoveButtonElements(): HTMLButtonElement[] {
    return this.removeButtonRefs().map((ref) => ref.nativeElement);
  }

  getPrevMobilePairButtonElement(): HTMLButtonElement | null {
    return this.prevMobilePairButtonRef()?.nativeElement ?? null;
  }

  getNextMobilePairButtonElement(): HTMLButtonElement | null {
    return this.nextMobilePairButtonRef()?.nativeElement ?? null;
  }

  isSlugHydrating(slug: string): boolean {
    return this.hydratingSlugs().has(slug);
  }

  onRemoveClick(slug: string, index: number): void {
    this.removeRequested.emit({ slug, index });
  }

  onLaunchClick(slug: string): void {
    this.launchNavigated.emit(slug);
  }

  getCondicoesEspeciais(launch: Lancamento): readonly string[] {
    return getLaunchSpecialConditions(launch);
  }

  getDiferenciais(launch: Lancamento): readonly string[] {
    return getLaunchHighlights(launch);
  }

  getEntradaMinima(launch: Lancamento): number | undefined {
    return getLaunchMinimumDownPayment(launch);
  }

  hasExplicitPricePerSqm(launch: Lancamento): boolean {
    return hasExplicitPricePerSqm(launch);
  }

  formatPricePerSqm(launch: Lancamento): string {
    return formatComparisonPricePerSqm(launch);
  }

  formatValue(value: string | undefined): string {
    return formatComparisonValue(value);
  }

  formatPrice(value: number | undefined): string {
    return formatComparisonPrice(value);
  }
}
