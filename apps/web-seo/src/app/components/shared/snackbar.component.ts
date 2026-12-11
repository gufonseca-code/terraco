import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../core/toast.service';
import { TerracoIconComponent } from './terraco-icon.component';

/**
 * Root-level Material 3 Expressive floating pill snackbar.
 * Positioned above safe-area insets, consent banner, and favorites tray.
 */
@Component({
  selector: 'app-snackbar',
  imports: [TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toast(); as currentToast) {
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="snackbar"
        [attr.data-tone]="currentToast.tone"
        animate.enter="terraco-toolbar-enter"
        animate.leave="terraco-toolbar-leave"
        [style.bottom]="'calc(1.25rem + env(safe-area-inset-bottom, 0px) + max(var(--terraco-bottom-inset, 0px), var(--terraco-consent-banner-inset, 0px)))'"
        class="pointer-events-none fixed left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-pill bg-ink px-4 py-2.5 text-ink-inverse shadow-floating motion-reduce:animate-none"
      >
        <app-icon
          [name]="currentToast.tone === 'error' ? 'close' : 'check'"
          [svgClass]="
            currentToast.tone === 'error'
              ? 'h-4 w-4 shrink-0 text-highlight'
              : 'h-4 w-4 shrink-0 text-brand-soft'
          "
        />
        <span class="type-ui-meta font-medium whitespace-nowrap">
          {{ currentToast.message }}
        </span>
      </div>
    }
  `,
})
export class SnackbarComponent {
  private readonly toastService = inject(ToastService);

  protected readonly toast = this.toastService.current;
}
