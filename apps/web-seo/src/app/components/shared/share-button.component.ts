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
import { LiveAnnouncerService } from '../../core';
import { TerracoIconComponent } from './terraco-icon.component';

const COPIED_FEEDBACK_DURATION_MS = 2000;

/**
 * Reusable share button supporting circular icon and pill button variants.
 * Uses the Web Share API when available, falls back to clipboard copy,
 * and announces "Link copiado" via LiveAnnouncerService.
 */
@Component({
  selector: 'app-share-button',
  imports: [TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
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
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly title = input.required<string>();
  readonly text = input<string>('');
  readonly url = input.required<string>();
  readonly variant = input<'icon' | 'button'>('icon');
  readonly label = input<string>('Compartilhar');
  readonly ariaLabel = input<string>('');
  readonly compactOnMobile = input<boolean>(false);

  readonly copied = signal(false);

  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  readonly resolvedAriaLabel = computed(() => {
    if (this.copied()) {
      return 'Link copiado';
    }
    const custom = this.ariaLabel().trim();
    if (custom) {
      return custom;
    }
    return `Compartilhar ${this.title()}`;
  });

  readonly buttonClasses = computed(() => {
    if (this.variant() === 'button') {
      const mobileSizing = this.compactOnMobile()
        ? 'min-w-[44px] px-0 sm:min-w-0 sm:px-3.5'
        : 'px-4';
      const toneClasses = this.copied()
        ? 'border-brand/35 bg-brand-soft text-brand shadow-chip'
        : 'border-border-subtle bg-elevated/92 text-ink hover:border-ink/25 hover:bg-surface';
      return `terraco-m3-tonal-btn type-ui-meta group inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 border font-medium whitespace-nowrap ${mobileSizing} ${toneClasses}`;
    }

    return `terraco-m3-icon-toggle group inline-flex h-11 w-11 shrink-0 items-center justify-center border cursor-pointer backdrop-blur-sm ${
      this.copied()
        ? 'border-brand/35 bg-brand-soft text-brand shadow-chip'
        : 'border-border-subtle bg-elevated/92 text-ink hover:border-ink/25 hover:bg-elevated hover:text-brand hover:shadow-card'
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
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      this.liveAnnouncer.announce('Link copiado');
      this.clearResetTimer();
      this.resetTimer = setTimeout(() => {
        this.resetTimer = null;
        this.copied.set(false);
      }, COPIED_FEEDBACK_DURATION_MS);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  private clearResetTimer(): void {
    if (this.resetTimer !== null) {
      clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }
}
