import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { type ShareOutcome, shareOrCopyUrl } from '../../core';

export type ShareButtonVariant = 'icon' | 'pill' | 'chip';

const COPIED_FEEDBACK_DURATION_MS = 2500;

@Component({
  selector: 'app-share-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex items-center',
  },
  template: `
    @if (variant() === 'pill') {
      <div class="inline-flex flex-wrap items-center gap-2.5">
        @if (copiedVisible()) {
          <span
            data-testid="share-copied-pill"
            aria-hidden="true"
            class="inline-flex items-center gap-1.5 rounded-pill bg-success-bg px-3 py-1.5 text-ui-caption font-medium text-brand"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-3.5 w-3.5 shrink-0"
            >
              <path d="m4.5 12.75 6 6 9-13.5" />
            </svg>
            <span>Link copiado</span>
          </span>
        }

        <button
          type="button"
          data-testid="share-button"
          (click)="onShare($event)"
          [attr.aria-label]="resolvedAriaLabel()"
          class="terraco-btn inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-pill border border-brand bg-elevated px-4 py-2 text-ui-meta font-medium text-brand transition-colors hover:bg-success-bg/60 sm:text-sm"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="h-4 w-4 shrink-0"
          >
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
          <span>{{ label() }}</span>
        </button>
      </div>
    } @else if (variant() === 'chip') {
      <button
        type="button"
        data-testid="share-button"
        (click)="onShare($event)"
        [attr.aria-label]="resolvedAriaLabel()"
        [class]="chipClasses()"
      >
        @if (copiedVisible()) {
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="h-3.5 w-3.5 shrink-0"
          >
            <path d="m4.5 12.75 6 6 9-13.5" />
          </svg>
          <span data-testid="share-copied-label">Link copiado</span>
        } @else {
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="h-3.5 w-3.5 shrink-0"
          >
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
          <span>{{ label() }}</span>
        }
      </button>
    } @else {
      <span class="relative inline-flex items-center">
        @if (copiedVisible()) {
          <span
            data-testid="share-copied-badge"
            aria-hidden="true"
            class="pointer-events-none absolute right-full mr-2 inline-flex items-center gap-1 rounded-pill bg-success-bg px-2.5 py-1 text-ui-caption font-medium whitespace-nowrap text-brand shadow-chip"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-3 w-3 shrink-0"
            >
              <path d="m4.5 12.75 6 6 9-13.5" />
            </svg>
            <span>Link copiado</span>
          </span>
        }

        <button
          type="button"
          data-testid="share-button"
          (click)="onShare($event)"
          [attr.aria-label]="resolvedAriaLabel()"
          [class]="iconButtonClasses()"
        >
          @if (copiedVisible()) {
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-4 w-4 text-brand"
            >
              <path d="m4.5 12.75 6 6 9-13.5" />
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
              class="h-4 w-4 transition-transform duration-200 ease-[var(--ease-expressive)] group-active:scale-90 motion-reduce:transition-none motion-reduce:group-active:scale-100"
            >
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
          }
        </button>
      </span>
    }

    <span
      data-testid="share-live-status"
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      >{{ liveAnnouncement() }}</span
    >
  `,
})
export class ShareButtonComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly title = input.required<string>();
  readonly url = input.required<string>();
  readonly text = input<string>('');
  readonly label = input<string>('Compartilhar');
  readonly ariaLabel = input<string>('');
  readonly variant = input<ShareButtonVariant>('icon');

  readonly shared = output<ShareOutcome>();

  readonly copiedVisible = signal(false);
  readonly liveAnnouncement = signal('');

  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  readonly resolvedAriaLabel = computed(() => {
    const custom = this.ariaLabel().trim();
    if (custom) {
      return custom;
    }
    return `Compartilhar ${this.title()}`;
  });

  readonly iconButtonClasses = computed(
    () =>
      `terraco-m3-icon-toggle group inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center border backdrop-blur-sm ${
        this.copiedVisible()
          ? 'border-brand/40 bg-success-bg text-brand shadow-chip'
          : 'border-border-subtle bg-elevated/92 text-ink hover:border-ink/25 hover:bg-elevated hover:text-brand hover:shadow-card'
      }`,
  );

  readonly chipClasses = computed(
    () =>
      `terraco-btn inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-pill px-3.5 py-1 text-ui-meta font-medium transition-colors ${
        this.copiedVisible()
          ? 'bg-success-bg text-brand'
          : 'text-ink-muted hover:bg-surface hover:text-ink'
      }`,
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

    const outcome = await shareOrCopyUrl({
      title: this.title(),
      text: this.text() || undefined,
      url: this.url(),
    });

    this.shared.emit(outcome);

    if (outcome === 'copied') {
      this.clearResetTimer();
      this.copiedVisible.set(true);
      this.liveAnnouncement.set('Link copiado');
      this.resetTimer = setTimeout(() => {
        this.copiedVisible.set(false);
        this.liveAnnouncement.set('');
        this.resetTimer = null;
      }, COPIED_FEEDBACK_DURATION_MS);
    } else if (outcome === 'shared') {
      this.clearResetTimer();
      this.liveAnnouncement.set('Link compartilhado');
      this.resetTimer = setTimeout(() => {
        this.liveAnnouncement.set('');
        this.resetTimer = null;
      }, COPIED_FEEDBACK_DURATION_MS);
    }
  }

  private clearResetTimer(): void {
    if (this.resetTimer !== null) {
      clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }
}
