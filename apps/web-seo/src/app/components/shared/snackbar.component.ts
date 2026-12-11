import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  inject,
  viewChild,
} from '@angular/core';
import { ToastService } from '../../core';

type PopoverElement = HTMLElement & {
  showPopover: () => void;
  hidePopover: () => void;
};

function supportsPopoverApi(element: HTMLElement): element is PopoverElement {
  return (
    typeof (element as Partial<PopoverElement>).showPopover === 'function' &&
    typeof (element as Partial<PopoverElement>).hidePopover === 'function'
  );
}

function isPopoverOpen(element: HTMLElement): boolean {
  try {
    return typeof element.matches === 'function' && element.matches(':popover-open');
  } catch {
    return false;
  }
}

/**
 * Root-level Material 3 Expressive floating pill snackbar.
 * Promoted to the browser top layer via `popover="manual"` so it stays visible
 * and interactive above open native `<dialog>` modals, safe-area insets,
 * consent banner, and favorites tray.
 */
@Component({
  selector: 'app-snackbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toast(); as currentToast) {
      <div
        #snackbarRef
        popover="manual"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="snackbar"
        [attr.data-tone]="currentToast.tone"
        animate.enter="terraco-toolbar-enter"
        animate.leave="terraco-toolbar-leave"
        [style.bottom]="'calc(1.25rem + env(safe-area-inset-bottom, 0px) + max(var(--terraco-bottom-inset, 0px), var(--terraco-consent-banner-inset, 0px)))'"
        [class]="
          currentToast.action
            ? 'pointer-events-auto fixed inset-auto left-1/2 z-50 m-0 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center justify-between gap-2 overflow-visible rounded-pill border-0 bg-ink py-1 pr-2 pl-4 text-ink-inverse shadow-floating motion-reduce:animate-none'
            : 'pointer-events-auto fixed inset-auto left-1/2 z-50 m-0 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 overflow-visible rounded-pill border-0 bg-ink px-4 py-2.5 text-ink-inverse shadow-floating motion-reduce:animate-none'
        "
      >
        <div class="flex min-w-0 items-center gap-2">
          @if (currentToast.tone === 'error') {
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-4 w-4 shrink-0 text-highlight"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          } @else {
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-4 w-4 shrink-0 text-success-bg"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          }
          <span class="truncate text-[13px] leading-[1.4] font-medium">
            {{ currentToast.message }}
          </span>
        </div>
        @if (currentToast.action; as action) {
          <div class="flex shrink-0 items-center">
            <span aria-hidden="true" class="mx-2 h-4 w-px bg-ink-inverse/20"></span>
            <button
              type="button"
              data-testid="snackbar-action"
              (click)="onActionClick()"
              class="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-pill px-2.5 text-[13px] leading-[1.4] font-semibold whitespace-nowrap text-success-bg transition-opacity hover:opacity-85 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
            >
              {{ action.label }}
            </button>
          </div>
        }
      </div>
    }
  `,
})
export class SnackbarComponent {
  private readonly toastService = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  protected readonly toast = this.toastService.current;
  private readonly snackbarRef = viewChild<ElementRef<HTMLElement>>('snackbarRef');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const currentToast = this.toast();
      // Track topLayerVersion so opening a modal <dialog> re-promotes an active snackbar.
      this.toastService.topLayerVersion();
      const element = this.snackbarRef()?.nativeElement;

      if (!this.isBrowser || !currentToast || !element || !supportsPopoverApi(element)) {
        return;
      }

      if (isPopoverOpen(element)) {
        try {
          element.hidePopover();
        } catch {
          // Ignore if popover was already closed by the browser.
        }
      }

      try {
        element.showPopover();
      } catch {
        // Ignore if element is disconnected or popover API rejects in unsupported environments.
      }

      onCleanup(() => {
        if (!element.isConnected || !supportsPopoverApi(element)) {
          return;
        }
        if (isPopoverOpen(element)) {
          try {
            element.hidePopover();
          } catch {
            // Ignore cleanup errors when element is already leaving the DOM.
          }
        }
      });
    });
  }

  protected onActionClick(): void {
    this.toastService.triggerAction();
  }
}
