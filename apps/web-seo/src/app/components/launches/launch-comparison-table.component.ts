import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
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
import { type Lancamento, type LancamentoSummary } from '../../core';
import { restoreFocus } from '../shared/dialog.utils';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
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
} from './launch-comparison-table.helpers';

export {
  type ComparisonRowKey,
  formatComparisonPrice,
  formatComparisonPricePerSqm,
  formatComparisonValue,
  getLaunchHighlights,
  getLaunchMinimumDownPayment,
  getLaunchSpecialConditions,
  hasExplicitPricePerSqm,
} from './launch-comparison-table.helpers';

const MOBILE_VIEWPORT_QUERY = '(max-width: 639.98px)';
const EMPTY_HYDRATING_SLUGS: ReadonlySet<string> = new Set();

@Component({
  selector: 'app-launch-comparison-table',
  imports: [RouterLink, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-comparison-table.component.html',
})
export class LaunchComparisonTableComponent {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly launches = input.required<readonly (Lancamento | LancamentoSummary)[]>();
  readonly hydratingSlugs = input<ReadonlySet<string>>(EMPTY_HYDRATING_SLUGS);
  readonly stickyBgClass = input<string>('bg-canvas');
  readonly removeLabel = input<string>('Remover');
  readonly removeAriaSuffix = input<string>('do comparativo');
  readonly ariaLabelledBy = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);

  readonly removeRequested = output<{ readonly slug: string; readonly index: number }>();
  readonly launchNavigated = output<string>();
  readonly statusMessageChanged = output<string>();

  readonly highlightDifferencesOnly = signal<boolean>(false);
  readonly isMobileViewport = signal<boolean>(false);

  private readonly removeButtonRefs = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');
  private readonly prevMobilePairButtonRef =
    viewChild<ElementRef<HTMLButtonElement>>('prevMobilePairButton');
  private readonly nextMobilePairButtonRef =
    viewChild<ElementRef<HTMLButtonElement>>('nextMobilePairButton');

  private pendingPaginationFocus: 'prev' | 'next' | null = null;

  readonly mobileStartIndex = linkedSignal<number, number>({
    source: () => this.launches().length,
    computation: (count, previous) => {
      const maxStart = Math.max(0, count - 2);
      const prev = previous?.value ?? 0;
      return Math.min(Math.max(0, prev), maxStart);
    },
  });

  readonly displayedMobileLaunches = computed<readonly (Lancamento | LancamentoSummary)[]>(() => {
    const items = this.launches();
    if (items.length <= 2) {
      return items;
    }
    const start = this.mobileStartIndex();
    return items.slice(start, start + 2);
  });

  readonly hasMobilePagination = computed(() => this.launches().length > 2);
  readonly canGoPrevMobilePair = computed(() => this.mobileStartIndex() > 0);
  readonly canGoNextMobilePair = computed(
    () => this.mobileStartIndex() + 2 < this.launches().length,
  );
  readonly mobileRangeStart = computed(() => this.mobileStartIndex() + 1);
  readonly mobileRangeEnd = computed(() =>
    Math.min(this.launches().length, this.mobileStartIndex() + 2),
  );
  readonly mobileRangeLabel = computed(
    () => `${this.mobileRangeStart()}–${this.mobileRangeEnd()} de ${this.launches().length}`,
  );

  readonly canToggleDifferences = computed(() => this.launches().length >= 2);

  readonly isDifferencesOnlyActive = computed(
    () => this.canToggleDifferences() && this.highlightDifferencesOnly(),
  );

  readonly hasAnySpecialConditions = computed(() =>
    this.launches().some((launch) => this.getCondicoesEspeciais(launch).length > 0),
  );

  readonly isAnyHydrating = computed(() =>
    this.launches().some((launch) => this.hydratingSlugs().has(launch.slug)),
  );

  readonly showSpecialConditionsRow = computed(
    () => this.hasAnySpecialConditions() || this.isAnyHydrating(),
  );

  readonly rowDifferences = computed<Record<ComparisonRowKey, boolean>>(() =>
    computeComparisonRowDifferences(this.launches(), this.hydratingSlugs()),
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

  readonly stickyThumbnailSpacerClass = computed(
    () => `sticky left-0 z-10 w-36 px-4 pt-4 pb-2 sm:w-44 sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyHeaderCellClass = computed(
    () =>
      `type-ui-meta sticky top-0 left-0 z-30 w-36 border-b border-border-subtle px-4 py-3 align-bottom font-medium text-ink-muted shadow-[inset_0_-1px_0_var(--color-border-subtle)] sm:w-44 sm:px-6 ${this.stickyBgClass()}`,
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

  readonly mobileStickyHeaderRowClass = computed(
    () => `sticky top-0 z-20 grid border-b border-border-subtle ${this.stickyBgClass()}`,
  );

  constructor() {
    this.setupMobileViewportListener();

    afterRenderEffect({
      write: () => {
        // Track mobileStartIndex so boundary pagination focus runs after the view updates.
        this.mobileStartIndex();
        const prevMobilePairButton = this.prevMobilePairButtonRef()?.nativeElement ?? null;
        const nextMobilePairButton = this.nextMobilePairButtonRef()?.nativeElement ?? null;

        if (this.pendingPaginationFocus !== null) {
          const targetDirection = this.pendingPaginationFocus;
          this.pendingPaginationFocus = null;
          const targetButton =
            targetDirection === 'prev' ? prevMobilePairButton : nextMobilePairButton;
          restoreFocus(targetButton, null, { preventScroll: true });
        }
      },
    });
  }

  private setupMobileViewportListener(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    if (typeof win.matchMedia === 'function') {
      const mediaQuery = win.matchMedia(MOBILE_VIEWPORT_QUERY);
      this.isMobileViewport.set(mediaQuery.matches);
      const onChange = (event: MediaQueryListEvent): void => {
        this.isMobileViewport.set(event.matches);
      };
      mediaQuery.addEventListener?.('change', onChange);
      this.destroyRef.onDestroy(() => {
        mediaQuery.removeEventListener?.('change', onChange);
      });
      return;
    }

    this.isMobileViewport.set(win.innerWidth > 0 && win.innerWidth < 640);
  }

  prevMobilePair(): void {
    const current = this.mobileStartIndex();
    const next = Math.max(0, current - 1);
    if (next === current) {
      return;
    }

    const prevButton = this.prevMobilePairButtonRef()?.nativeElement ?? null;
    if (prevButton && this.document.activeElement === prevButton && next === 0) {
      this.pendingPaginationFocus = 'next';
    }

    this.mobileStartIndex.set(next);
    this.emitMobileRangeAnnouncement();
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
      this.pendingPaginationFocus = 'prev';
    }

    this.mobileStartIndex.set(next);
    this.emitMobileRangeAnnouncement();
  }

  private emitMobileRangeAnnouncement(): void {
    const names = this.displayedMobileLaunches()
      .map((launch) => launch.nome)
      .join(', ');
    this.statusMessageChanged.emit(`Comparando ${this.mobileRangeLabel()}: ${names}.`);
  }

  getMobileRowClass(key: ComparisonRowKey, tall = false): string {
    const padding = tall ? 'px-4 py-3.5' : 'px-4 py-3';
    const highlight = this.isRowHighlighted(key) ? ' bg-surface/60 border-l-2 border-brand' : '';
    return `grid ${padding}${highlight}`;
  }

  getMobileRowHeaderClass(key: ComparisonRowKey): string {
    const color = this.isRowHighlighted(key) ? 'text-ink' : 'text-ink-muted';
    return `type-ui-micro col-span-full mb-1.5 font-medium tracking-wider uppercase ${color}`;
  }

  toggleHighlightDifferencesOnly(): void {
    this.highlightDifferencesOnly.update((active) => !active);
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

  getStickyRowHeaderClass(key: ComparisonRowKey, tall = false): string {
    const base = tall ? this.stickyTallRowHeaderClass() : this.stickyRowHeaderClass();
    return this.isRowHighlighted(key) ? `${base} border-l-2 border-brand text-ink` : base;
  }

  getRemoveButtonElements(): HTMLButtonElement[] {
    return this.removeButtonRefs().map((ref) => ref.nativeElement);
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

  getCondicoesEspeciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return getLaunchSpecialConditions(launch);
  }

  getDiferenciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return getLaunchHighlights(launch);
  }

  getEntradaMinima(launch: Lancamento | LancamentoSummary): number | undefined {
    return getLaunchMinimumDownPayment(launch);
  }

  hasExplicitPricePerSqm(launch: Lancamento | LancamentoSummary): boolean {
    return hasExplicitPricePerSqm(launch);
  }

  formatPricePerSqm(launch: Lancamento | LancamentoSummary): string {
    return formatComparisonPricePerSqm(launch);
  }

  formatValue(value: string | undefined): string {
    return formatComparisonValue(value);
  }

  formatPrice(value: number | undefined): string {
    return formatComparisonPrice(value);
  }
}
