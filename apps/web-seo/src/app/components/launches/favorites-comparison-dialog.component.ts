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
import { ToastService, type Lancamento, type LancamentoSummary } from '../../core';
import {
  focusAdjacentOrFallback,
  getPageFocusFallback,
  hasActiveCssTransition,
  restoreFocus,
} from '../shared/dialog.utils';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { ShareButtonComponent } from '../shared/share-button.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  LaunchComparisonTableComponent,
  formatComparisonPrice,
  formatComparisonValue,
  getLaunchHighlights,
  getLaunchSpecialConditions,
} from './launch-comparison-table.component';

const MOBILE_VIEWPORT_QUERY = '(max-width: 639.98px)';
const EMPTY_HYDRATING_SLUGS: ReadonlySet<string> = new Set();

@Component({
  selector: 'app-favorites-comparison-dialog',
  imports: [
    RouterLink,
    DialogBackdropDismissDirective,
    LaunchComparisonTableComponent,
    M3ButtonDirective,
    ShareButtonComponent,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './favorites-comparison-dialog.component.html',
})
export class FavoritesComparisonDialogComponent {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toastService = inject(ToastService);

  readonly isOpen = input.required<boolean>();
  readonly savedLaunches = input.required<readonly (Lancamento | LancamentoSummary)[]>();
  readonly hydratingSlugs = input<ReadonlySet<string>>(EMPTY_HYDRATING_SLUGS);
  readonly whatsappComparatorHref = input.required<string>();
  readonly comparisonShareUrl = input('');
  readonly comparisonShareTitle = input('Comparativo de lançamentos — Terraço');
  readonly comparisonShareText = input('');
  readonly statusMessage = input('');
  readonly openerElement = input<HTMLElement | null>(null);
  readonly fallbackFocusTarget = input<HTMLElement | null>(null);

  readonly closed = output<void>();
  readonly removeRequested = output<{ readonly slug: string; readonly index: number }>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly prevMobilePairButtonRef =
    viewChild<ElementRef<HTMLButtonElement>>('prevMobilePairButton');
  private readonly nextMobilePairButtonRef =
    viewChild<ElementRef<HTMLButtonElement>>('nextMobilePairButton');
  private readonly removeButtons = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');
  private readonly comparisonTableRef = viewChild(LaunchComparisonTableComponent);

  readonly isMobileViewport = signal(false);
  readonly savedCount = computed(() => this.savedLaunches().length);

  readonly activeStatusMessage = linkedSignal({
    source: () => ({ status: this.statusMessage(), isOpen: this.isOpen() }),
    computation: ({ status, isOpen }) => (isOpen ? status : ''),
  });

  readonly mobileStartIndex = linkedSignal<number, number>({
    source: () => this.savedLaunches().length,
    computation: (count, previous) => {
      const maxStart = Math.max(0, count - 2);
      const prev = previous?.value ?? 0;
      return Math.min(Math.max(0, prev), maxStart);
    },
  });

  readonly displayedMobileLaunches = computed<readonly (Lancamento | LancamentoSummary)[]>(() => {
    const launches = this.savedLaunches();
    if (launches.length <= 2) {
      return launches;
    }
    const start = this.mobileStartIndex();
    return launches.slice(start, start + 2);
  });

  readonly hasMobilePagination = computed(() => this.savedCount() > 2);
  readonly canGoPrevMobilePair = computed(() => this.mobileStartIndex() > 0);
  readonly canGoNextMobilePair = computed(() => this.mobileStartIndex() + 2 < this.savedCount());

  readonly mobileRangeLabel = computed(() => {
    const count = this.savedCount();
    const start = this.mobileStartIndex() + 1;
    const end = Math.min(count, this.mobileStartIndex() + 2);
    return `${start}–${end} de ${count}`;
  });

  readonly hasAnySpecialConditions = computed(() =>
    this.savedLaunches().some((launch) => this.getCondicoesEspeciais(launch).length > 0),
  );

  readonly isAnyHydrating = computed(() =>
    this.savedLaunches().some((launch) => this.hydratingSlugs().has(launch.slug)),
  );

  readonly showSpecialConditionsRow = computed(
    () => this.hasAnySpecialConditions() || this.isAnyHydrating(),
  );

  private readonly contentMounted = signal(false);
  readonly showContent = computed(() => this.isOpen() || this.contentMounted());

  private wasDialogOpen = false;
  private pendingRemovalIndex: number | null = null;
  private pendingPaginationFocus: 'prev' | 'next' | null = null;
  private exitCleanupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.setupMobileViewportListener();

    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        const savedCount = this.savedLaunches().length;
        const shouldOpen = this.isOpen() && savedCount > 0;
        const fallbackTarget = this.fallbackFocusTarget();
        const closeButton = this.closeButtonRef()?.nativeElement ?? null;
        const prevMobilePairButton = this.prevMobilePairButtonRef()?.nativeElement ?? null;
        const nextMobilePairButton = this.nextMobilePairButtonRef()?.nativeElement ?? null;
        const removeButtons = this.isMobileViewport()
          ? this.removeButtons().map((ref) => ref.nativeElement)
          : (this.comparisonTableRef()?.getRemoveButtonElements() ?? []);
        // Track mobileStartIndex so boundary pagination focus runs after the view updates.
        this.mobileStartIndex();

        if (shouldOpen) {
          this.clearExitCleanupTimer();
          this.contentMounted.set(true);
          if (dialog && !dialog.open) {
            dialog.showModal();
            this.toastService.promoteActiveToTopLayer();
          }
          this.wasDialogOpen = true;

          if (this.pendingRemovalIndex !== null) {
            const removedIndex = this.pendingRemovalIndex;
            this.pendingRemovalIndex = null;
            this.pendingPaginationFocus = null;
            focusAdjacentOrFallback(
              removeButtons,
              removedIndex,
              closeButton ?? getPageFocusFallback(),
            );
          } else if (this.pendingPaginationFocus !== null) {
            const targetDirection = this.pendingPaginationFocus;
            this.pendingPaginationFocus = null;
            const targetButton =
              targetDirection === 'prev' ? prevMobilePairButton : nextMobilePairButton;
            restoreFocus(targetButton, closeButton ?? getPageFocusFallback(), {
              preventScroll: true,
            });
          }
          return;
        }

        if (dialog && dialog.open) {
          dialog.close();
        }

        if (this.wasDialogOpen) {
          this.wasDialogOpen = false;
          this.pendingRemovalIndex = null;
          this.pendingPaginationFocus = null;
          const opener = this.openerElement();

          if (savedCount > 0) {
            restoreFocus(opener, fallbackTarget ?? getPageFocusFallback());
          } else {
            restoreFocus(null, getPageFocusFallback());
          }

          if (savedCount > 0 && hasActiveCssTransition(dialog)) {
            this.scheduleExitCleanup();
          } else {
            this.contentMounted.set(false);
          }
        }
      },
    });

    this.destroyRef.onDestroy(() => {
      this.clearExitCleanupTimer();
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
    this.announceMobileRangeChange();
  }

  nextMobilePair(): void {
    const current = this.mobileStartIndex();
    const maxStart = Math.max(0, this.savedCount() - 2);
    const next = Math.min(maxStart, current + 1);
    if (next === current) {
      return;
    }

    const nextButton = this.nextMobilePairButtonRef()?.nativeElement ?? null;
    if (nextButton && this.document.activeElement === nextButton && next >= maxStart) {
      this.pendingPaginationFocus = 'prev';
    }

    this.mobileStartIndex.set(next);
    this.announceMobileRangeChange();
  }

  private announceMobileRangeChange(): void {
    const names = this.displayedMobileLaunches()
      .map((launch) => launch.nome)
      .join(', ');
    this.activeStatusMessage.set(`Comparando ${this.mobileRangeLabel()}: ${names}.`);
  }

  isSlugHydrating(slug: string): boolean {
    return this.hydratingSlugs().has(slug);
  }

  close(): void {
    this.closed.emit();
  }

  removeLaunch(slug: string, index: number): void {
    this.pendingRemovalIndex = index >= 0 ? index : 0;
    this.removeRequested.emit({ slug, index });
  }

  onDialogClose(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  onDialogTransitionEnd(event: TransitionEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog || event.target !== dialog || dialog.open || this.isOpen()) {
      return;
    }
    this.clearExitCleanupTimer();
    this.contentMounted.set(false);
  }

  private scheduleExitCleanup(): void {
    this.clearExitCleanupTimer();
    this.exitCleanupTimer = setTimeout(() => {
      this.exitCleanupTimer = null;
      if (!this.isOpen()) {
        this.contentMounted.set(false);
      }
    }, 450);
  }

  private clearExitCleanupTimer(): void {
    if (this.exitCleanupTimer !== null) {
      clearTimeout(this.exitCleanupTimer);
      this.exitCleanupTimer = null;
    }
  }

  getCondicoesEspeciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return getLaunchSpecialConditions(launch);
  }

  getDiferenciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return getLaunchHighlights(launch);
  }

  formatValue(value: string | undefined): string {
    return formatComparisonValue(value);
  }

  formatPrice(value: number | undefined): string {
    return formatComparisonPrice(value);
  }
}
