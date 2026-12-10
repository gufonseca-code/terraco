import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { LiveAnnouncerService, ToastService } from '../../core';
import { M3ButtonDirective, type M3ButtonVariant } from './m3-tactile.directives';
import { TerracoIconComponent } from './terraco-icon.component';

const COPIED_FEEDBACK_DURATION_MS = 2000;
const COPY_SUCCESS_MESSAGE = 'Link copiado';
const COPY_ERROR_MESSAGE = 'Não foi possível copiar o link';

/**
 * Reusable share button supporting M3 Expressive icon and tonal pill variants.
 * Uses the Web Share API when available, falls back to clipboard copy,
 * and surfaces feedback through both ToastService (snackbar) and LiveAnnouncerService.
 */
@Component({
  selector: 'app-share-button',
  imports: [M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      appM3Button
      [variant]="m3Variant()"
      (click)="onShare($event)"
      [attr.aria-label]="resolvedAriaLabel()"
      [attr.title]="copied() ? 'Link copiado' : label()"
      [class]="buttonClasses()"
    >
      <app-icon [name]="copied() ? 'check' : 'share'" [svgClass]="iconClasses()" />
      @if (variant() === 'button') {
        <span [class]="compactOnMobile() ? 'hidden sm:inline' : ''">
          {{ copied() ? 'Link copiado' : label() }}
        </span>
      }
    </button>
  `,
})
export class ShareButtonComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly toast = inject(ToastService);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly title = input.required<string>();
  readonly text = input<string>('');
  readonly url = input.required<string>();
  readonly variant = input<'icon' | 'button'>('icon');
  readonly label = input<string>('Compartilhar');
  readonly ariaLabel = input<string>('');
  readonly compactOnMobile = input<boolean>(false);
  readonly fullWidth = input<boolean>(false);

  readonly copied = signal(false);

  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  readonly m3Variant = computed<M3ButtonVariant>(() =>
    this.variant() === 'button' ? 'tonal' : 'icon',
  );

  readonly resolvedAriaLabel = computed(() => {
    if (this.copied()) {
      return COPY_SUCCESS_MESSAGE;
    }
    const custom = this.ariaLabel().trim();
    if (custom) {
      return custom;
    }
    return `Compartilhar ${this.title()}`;
  });

  readonly buttonClasses = computed(() => {
    if (this.variant() === 'button') {
      const sizing = this.fullWidth()
        ? 'type-ui-label w-full min-h-[44px] px-5 py-2 sm:min-h-[48px] sm:py-2.5'
        : this.compactOnMobile()
          ? 'type-ui-meta min-h-[44px] min-w-[44px] px-0 sm:min-w-0 sm:px-3.5'
          : 'type-ui-meta min-h-[44px] px-4';
      const copiedClasses = this.copied()
        ? 'border-brand/35! bg-brand-soft! text-brand! shadow-chip'
        : '';
      return `group inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap ${sizing} ${copiedClasses}`.trim();
    }

    return `group inline-flex h-11 w-11 shrink-0 items-center justify-center border ${
      this.copied()
        ? 'border-brand/35 bg-brand-soft text-brand shadow-chip'
        : 'border-border-subtle bg-surface-container text-ink hover:border-ink/25 hover:bg-surface-container-high hover:text-brand'
    }`;
  });

  readonly iconClasses = computed(
    () =>
      'h-4 w-4 shrink-0 transition-transform duration-[var(--duration-spring-fast)] ease-[var(--ease-spring-fast)] group-active:scale-90 motion-reduce:transition-none motion-reduce:group-active:scale-100',
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearResetTimer();
    });
  }

  async onShare(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    if (!this.isBrowser) {
      return;
    }

    const shareUrl = this.url().trim();
    if (!shareUrl) {
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const shareData: ShareData = {
          title: this.title(),
          url: shareUrl,
          ...(this.text().trim() ? { text: this.text().trim() } : {}),
        };
        await navigator.share(shareData);
        return;
      } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
          return;
        }
        // Fall back to clipboard copy on non-abort share failures.
      }
    }

    await this.copyToClipboard(shareUrl);
  }

  private async copyToClipboard(url: string): Promise<void> {
    if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
      this.notifyCopyError();
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      this.toast.success(COPY_SUCCESS_MESSAGE);
      this.liveAnnouncer.announce(COPY_SUCCESS_MESSAGE);
      this.clearResetTimer();
      this.resetTimer = setTimeout(() => {
        this.resetTimer = null;
        this.copied.set(false);
      }, COPIED_FEEDBACK_DURATION_MS);
    } catch {
      this.notifyCopyError();
    }
  }

  private notifyCopyError(): void {
    this.clearResetTimer();
    this.copied.set(false);
    this.toast.error(COPY_ERROR_MESSAGE);
    this.liveAnnouncer.announce(COPY_ERROR_MESSAGE);
  }

  private clearResetTimer(): void {
    if (this.resetTimer !== null) {
      clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }
}
