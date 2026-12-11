import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { ToastService } from '../../core';
import { M3ButtonDirective } from './m3-tactile.directives';
import { TerracoIconComponent } from './terraco-icon.component';

/**
 * Root-level Material 3 Expressive floating snackbar.
 * Positioned above safe-area insets, consent banner, and favorites tray.
 */
@Component({
  selector: 'app-snackbar',
  imports: [M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toast(); as currentToast) {
      <div
        [attr.role]="currentToast.tone === 'error' ? 'alert' : 'status'"
        [attr.aria-live]="currentToast.tone === 'error' ? 'assertive' : 'polite'"
        aria-atomic="true"
        data-testid="snackbar"
        [attr.data-tone]="currentToast.tone"
        animate.enter="terraco-toolbar-enter"
        animate.leave="terraco-toolbar-leave"
        (mouseenter)="onMouseEnter()"
        (mouseleave)="onMouseLeave()"
        (focusin)="onFocusIn()"
        (focusout)="onFocusOut($event)"
        [style.bottom]="'calc(1.25rem + env(safe-area-inset-bottom, 0px) + max(var(--terraco-bottom-inset, 0px), var(--terraco-consent-banner-inset, 0px)))'"
        class="fixed left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center justify-between gap-2 rounded-m3-md bg-ink py-2 pr-1.5 pl-4 text-ink-inverse shadow-floating transition-[bottom] duration-[var(--duration-ui)] ease-[var(--ease-ui)] motion-reduce:animate-none motion-reduce:transition-none"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <app-icon
            [name]="currentToast.tone === 'error' ? 'close' : 'check'"
            [svgClass]="
              currentToast.tone === 'error'
                ? 'h-4 w-4 shrink-0 text-highlight'
                : 'h-4 w-4 shrink-0 text-brand-soft'
            "
          />
          <span class="type-ui-meta min-w-0 font-medium leading-snug break-words">
            {{ currentToast.message }}
          </span>
        </div>
        <button
          type="button"
          appM3Button
          variant="icon"
          aria-label="Fechar aviso"
          data-testid="snackbar-dismiss"
          (click)="dismiss()"
          class="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-pill text-ink-inverse/85 transition-colors hover:bg-white/15 hover:text-ink-inverse focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink-inverse motion-reduce:transition-none"
        >
          <app-icon name="close" svgClass="h-4 w-4 shrink-0" />
        </button>
      </div>
    }
  `,
})
export class SnackbarComponent {
  private readonly toastService = inject(ToastService);

  protected readonly toast = this.toastService.current;

  private isHovered = false;
  private isFocused = false;

  constructor() {
    effect(() => {
      if (!this.toast()) {
        this.isHovered = false;
        this.isFocused = false;
      }
    });
  }

  protected onMouseEnter(): void {
    this.isHovered = true;
    this.toastService.pause();
  }

  protected onMouseLeave(): void {
    this.isHovered = false;
    if (!this.isFocused) {
      this.toastService.resume();
    }
  }

  protected onFocusIn(): void {
    this.isFocused = true;
    this.toastService.pause();
  }

  protected onFocusOut(event: FocusEvent): void {
    const container = event.currentTarget as HTMLElement | null;
    const nextFocused = event.relatedTarget as Node | null;
    if (container && nextFocused && container.contains(nextFocused)) {
      return;
    }

    this.isFocused = false;
    if (!this.isHovered) {
      this.toastService.resume();
    }
  }

  protected dismiss(): void {
    this.isHovered = false;
    this.isFocused = false;
    this.toastService.dismiss();
  }
}
