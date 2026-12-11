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
} from '@angular/core';
import { type Lancamento } from '../../core';
import { isPointerOutsideElement, supportsDialogClosedBy } from '../shared/dialog.utils';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { LaunchComparisonTableComponent } from './launch-comparison-table.component';

const MOBILE_VIEWPORT_QUERY = '(max-width: 639.98px)';
const EMPTY_HYDRATING_SLUGS: ReadonlySet<string> = new Set();

function isFocusableElement(el: HTMLElement | null): el is HTMLElement {
  return !!el && el.isConnected && !(el as HTMLButtonElement).disabled;
}

function focusSafely(
  primary: HTMLElement | null,
  fallback: HTMLElement | null,
  options?: FocusOptions,
): void {
  if (isFocusableElement(primary)) {
    primary.focus(options);
    return;
  }
  if (isFocusableElement(fallback)) {
    fallback.focus(options);
  }
}

@Component({
  selector: 'app-favorites-comparison-dialog',
  imports: [LaunchComparisonTableComponent, M3ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './favorites-comparison-dialog.component.html',
})
export class FavoritesComparisonDialogComponent {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly isOpen = input.required<boolean>();
  readonly savedLaunches = input.required<readonly Lancamento[]>();
  readonly hydratingSlugs = input<ReadonlySet<string>>(EMPTY_HYDRATING_SLUGS);
  readonly whatsappComparatorHref = input.required<string>();
  readonly statusMessage = input('');
  readonly openerElement = input<HTMLElement | null>(null);
  readonly fallbackFocusTarget = input<HTMLElement | null>(null);

  readonly closed = output<void>();
  readonly removeRequested = output<{ readonly slug: string; readonly index: number }>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly comparisonTableRef = viewChild(LaunchComparisonTableComponent);

  readonly isMobileViewport = signal(false);
  readonly savedCount = computed(() => this.savedLaunches().length);

  readonly activeStatusMessage = linkedSignal({
    source: () => ({ status: this.statusMessage(), isOpen: this.isOpen() }),
    computation: ({ status, isOpen }) => (isOpen ? status : ''),
  });

  private wasDialogOpen = false;
  private pendingRemovalIndex: number | null = null;
  private pendingPaginationFocus: 'prev' | 'next' | null = null;
  private pressedOutsideDialog = false;

  constructor() {
    this.setupMobileViewportListener();

    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        const savedCount = this.savedLaunches().length;
        const shouldOpen = this.isOpen() && savedCount > 0;
        const fallbackTarget = this.fallbackFocusTarget();
        const closeButton = this.closeButtonRef()?.nativeElement ?? null;
        const table = this.comparisonTableRef();
        const prevMobilePairButton = table?.getPrevMobilePairButtonElement() ?? null;
        const nextMobilePairButton = table?.getNextMobilePairButtonElement() ?? null;
        const removeButtons = table?.getRemoveButtonElements() ?? [];
        // Track mobileStartIndex so boundary pagination focus runs after the view updates.
        table?.mobileStartIndex();

        if (shouldOpen) {
          if (dialog && !dialog.open) {
            dialog.showModal();
          }
          this.wasDialogOpen = true;

          if (this.pendingRemovalIndex !== null) {
            const removedIndex = this.pendingRemovalIndex;
            this.pendingRemovalIndex = null;
            this.pendingPaginationFocus = null;
            const adjacentTarget =
              removeButtons[Math.min(removedIndex, removeButtons.length - 1)] ?? null;
            focusSafely(adjacentTarget, closeButton);
          } else if (this.pendingPaginationFocus !== null) {
            const targetDirection = this.pendingPaginationFocus;
            this.pendingPaginationFocus = null;
            const targetButton =
              targetDirection === 'prev' ? prevMobilePairButton : nextMobilePairButton;
            focusSafely(targetButton, closeButton, { preventScroll: true });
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
          if (savedCount > 0) {
            focusSafely(this.openerElement(), fallbackTarget);
          }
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

  onPaginationBoundaryReached(target: 'prev' | 'next'): void {
    this.pendingPaginationFocus = target;
  }

  onTableStatusAnnouncement(message: string): void {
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

  onDialogPointerDown(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    this.pressedOutsideDialog = !!dialog && isPointerOutsideElement(event, dialog);
  }

  onDialogPointerUp(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    if (this.pressedOutsideDialog && dialog && isPointerOutsideElement(event, dialog)) {
      this.close();
    }
    this.pressedOutsideDialog = false;
  }
}
