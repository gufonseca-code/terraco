import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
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
import { LaunchComparisonTableComponent } from './launch-comparison-table.component';

const EMPTY_HYDRATING_SLUGS: ReadonlySet<string> = new Set();

@Component({
  selector: 'app-favorites-comparison-dialog',
  imports: [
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
  private readonly comparisonTableRef = viewChild(LaunchComparisonTableComponent);

  readonly savedCount = computed(() => this.savedLaunches().length);

  readonly activeStatusMessage = linkedSignal({
    source: () => ({ status: this.statusMessage(), isOpen: this.isOpen() }),
    computation: ({ status, isOpen }) => (isOpen ? status : ''),
  });

  private readonly contentMounted = signal(false);
  readonly showContent = computed(() => this.isOpen() || this.contentMounted());

  private wasDialogOpen = false;
  private pendingRemovalIndex: number | null = null;
  private exitCleanupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        const savedCount = this.savedLaunches().length;
        const shouldOpen = this.isOpen() && savedCount > 0;
        const fallbackTarget = this.fallbackFocusTarget();
        const closeButton = this.closeButtonRef()?.nativeElement ?? null;
        const removeButtons = this.comparisonTableRef()?.getRemoveButtonElements() ?? [];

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

  onTableStatusMessage(message: string): void {
    this.activeStatusMessage.set(message);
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
}
