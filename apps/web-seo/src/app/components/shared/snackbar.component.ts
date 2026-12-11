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
import { TerracoIconComponent } from './terraco-icon.component';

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
  imports: [TerracoIconComponent],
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
          <app-icon
            [name]="currentToast.tone === 'error' ? 'close' : 'check'"
            [svgClass]="
              currentToast.tone === 'error'
                ? 'h-4 w-4 shrink-0 text-highlight'
                : 'h-4 w-4 shrink-0 text-brand-soft'
            "
          />
          <span class="type-ui-meta truncate font-medium">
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
              class="type-ui-meta inline-flex min-h-[44px] items-center justify-center rounded-pill px-2.5 font-semibold whitespace-nowrap text-brand-soft transition-opacity hover:opacity-85 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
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
