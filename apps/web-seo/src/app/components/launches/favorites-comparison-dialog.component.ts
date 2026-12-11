import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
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
  private readonly removeButtons = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');
  private readonly comparisonTableRef = viewChild(LaunchComparisonTableComponent);

  readonly isMobileViewport = signal(false);
  readonly savedCount = computed(() => this.savedLaunches().length);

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
        const removeButtons = this.isMobileViewport()
          ? this.removeButtons().map((ref) => ref.nativeElement)
          : (this.comparisonTableRef()?.getRemoveButtonElements() ?? []);

        if (shouldOpen) {
          this.clearExitCleanupTimer();
          this.contentMounted.set(true);
          if (dialog && !dialog.open) {
            dialog.showModal();
          }
          this.wasDialogOpen = true;

          if (this.pendingRemovalIndex !== null) {
            const removedIndex = this.pendingRemovalIndex;
            this.pendingRemovalIndex = null;
            focusAdjacentOrFallback(
              removeButtons,
              removedIndex,
              closeButton ?? getPageFocusFallback(),
            );
          }
          return;
        }

        if (dialog && dialog.open) {
          dialog.close();
        }

        if (this.wasDialogOpen) {
          this.wasDialogOpen = false;
          this.pendingRemovalIndex = null;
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
    this.mobileStartIndex.update((index) => Math.max(0, index - 1));
  }

  nextMobilePair(): void {
    const maxStart = Math.max(0, this.savedCount() - 2);
    this.mobileStartIndex.update((index) => Math.min(maxStart, index + 1));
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
