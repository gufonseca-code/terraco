import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsentService } from '../../core/consent.service';
import { FavoritesService } from '../../core/favorites.service';

@Component({
  selector: 'app-consent-banner',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onDocumentEscape()',
  },
  template: `
    @if (consentService.bannerOpen()) {
      <div #bannerContainer class="pointer-events-none fixed inset-x-0 bottom-0 z-50 p-3 sm:p-3">
        <section
          #bannerRef
          role="region"
          tabindex="-1"
          aria-labelledby="consent-banner-title"
          aria-describedby="consent-banner-description"
          (keydown.escape)="onDismiss()"
          animate.enter="terraco-toolbar-enter"
          animate.leave="terraco-toolbar-leave"
          class="pointer-events-auto relative mx-auto w-full max-w-2xl rounded-2xl border border-border-strong/40 bg-canvas p-4 text-ink shadow-floating outline-none motion-reduce:animate-none sm:max-w-5xl sm:px-5 sm:py-2.5"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 flex-wrap items-center gap-2.5">
              <h2
                id="consent-banner-title"
                class="font-display text-[1.0625rem] font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:text-[1.125rem]"
              >
                @if (isReopened()) {
                  Preferências de cookies
                } @else {
                  Seus dados, sua escolha
                }
              </h2>

              @if (isAccepted()) {
                <span
                  class="inline-flex items-center rounded-pill bg-success-bg px-2.5 py-0.5 text-[12px] font-medium leading-[1.35] text-success-fg"
                >
                  Cookies de medição ativos
                </span>
              } @else if (isDeclined()) {
                <span
                  class="inline-flex items-center rounded-pill border border-border-subtle bg-surface px-2.5 py-0.5 text-[12px] font-medium leading-[1.35] text-ink-muted"
                >
                  Apenas cookies essenciais
                </span>
              }
            </div>

            <button
              type="button"
              (click)="onDismiss()"
              [attr.aria-label]="
                isReopened() ? 'Fechar preferências de cookies' : 'Fechar aviso de cookies'
              "
              class="terraco-m3-icon-btn -mr-2 -my-2 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-transparent text-ink-muted transition-colors duration-150 motion-reduce:transition-none hover:border-border-subtle hover:bg-surface hover:text-ink"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="h-4 w-4"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <div
            class="mt-2 flex flex-col gap-3 sm:mt-1 sm:flex-row sm:items-center sm:justify-between sm:gap-5"
          >
            <p
              id="consent-banner-description"
              class="min-w-0 flex-1 text-[13px] font-normal leading-[1.5] text-ink-muted"
            >
              @if (isAccepted()) {
                Você aceitou cookies de medição (Google Analytics 4 e Meta Pixel). Alterar sua
                escolha tem efeito imediato. Saiba mais na nossa
              } @else if (isDeclined()) {
                Você recusou cookies de medição (Google Analytics 4 e Meta Pixel). Alterar sua
                escolha tem efeito imediato. Saiba mais na nossa
              } @else {
                Usamos cookies de medição para entender como o site é usado e melhorar os
                lançamentos que mostramos. Nada é carregado antes da sua escolha. Saiba mais na
                nossa
              }
              <a
                routerLink="/privacidade"
                (click)="onPrivacyLinkClick()"
                class="font-medium text-brand underline decoration-brand/40 underline-offset-4 transition-colors duration-150 motion-reduce:transition-none hover:text-brand-hover hover:decoration-brand-hover"
              >
                Política de Privacidade</a
              >.
            </p>

            <div class="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                (click)="onDecline()"
                [attr.aria-pressed]="isReopened() ? (isDeclined() ? 'true' : 'false') : null"
                class="terraco-m3-tonal-btn inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 border border-control-border bg-surface px-5 py-2 text-[13px] font-medium leading-[1.3] text-ink hover:border-control-border-hover hover:bg-elevated sm:flex-none"
                [class.border-ink/45]="isDeclined()"
              >
                @if (isDeclined()) {
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-4 w-4 shrink-0"
                  >
                    <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                  </svg>
                }
                <span>Recusar</span>
              </button>

              <button
                type="button"
                (click)="onAccept()"
                [attr.aria-pressed]="isReopened() ? (isAccepted() ? 'true' : 'false') : null"
                class="terraco-btn inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 border border-brand bg-success-bg px-5 py-2 text-[13px] font-medium leading-[1.3] text-success-fg hover:border-brand-hover hover:bg-brand/15 sm:flex-none"
              >
                @if (isAccepted()) {
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-4 w-4 shrink-0"
                  >
                    <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                  </svg>
                }
                <span>Aceitar</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    }
  `,
})
export class ConsentBannerComponent {
  protected readonly consentService = inject(ConsentService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly isAccepted = computed(() => this.consentService.status() === 'accepted');
  protected readonly isDeclined = computed(() => this.consentService.status() === 'declined');
  protected readonly isReopened = computed(() => this.consentService.status() !== 'pending');
  private readonly hasActiveTrayConsumer = computed(
    () => this.favoritesService.favorites().length > 0 || this.favoritesService.canUndoClear(),
  );
  private readonly bannerContainerRef = viewChild<ElementRef<HTMLElement>>('bannerContainer');
  private readonly bannerRef = viewChild<ElementRef<HTMLElement>>('bannerRef');
  private wasOpen = false;
  private lastFocusRequestId = 0;
  private lastBannerHeight: number | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearBannerHeightVar();
    });

    afterRenderEffect((onCleanup) => {
      const isOpen = this.consentService.bannerOpen();
      const container = this.bannerContainerRef()?.nativeElement;
      const hasTrayConsumer = this.hasActiveTrayConsumer();

      if (!isOpen || !container || !hasTrayConsumer) {
        this.clearBannerHeightVar();
        return;
      }

      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver((entries) => {
          const entry = entries.at(-1);
          if (!entry) {
            return;
          }

          const borderBoxHeight = entry.borderBoxSize?.[0]?.blockSize;
          const rawHeight =
            typeof borderBoxHeight === 'number'
              ? borderBoxHeight
              : typeof entry.contentRect?.height === 'number'
                ? entry.contentRect.height
                : container.getBoundingClientRect().height;

          this.setBannerHeightVar(rawHeight);
        });
        observer.observe(container);
        onCleanup(() => observer.disconnect());
        return;
      }

      this.setBannerHeightVar(container.getBoundingClientRect().height);
    });

    afterRenderEffect(() => {
      const isOpen = this.consentService.bannerOpen();
      const openSource = this.consentService.bannerOpenSource();
      const focusRequestId = this.consentService.focusRequestId();
      const element = this.bannerRef()?.nativeElement;

      if (isOpen && element) {
        const shouldFocus =
          openSource === 'user' && (!this.wasOpen || focusRequestId !== this.lastFocusRequestId);
        if (shouldFocus) {
          element.focus({ preventScroll: true });
          this.lastFocusRequestId = focusRequestId;
        }
        this.wasOpen = true;
      } else if (!isOpen) {
        if (this.wasOpen) {
          this.wasOpen = false;
          const trigger = this.consentService.consumeTriggerElement();
          if (trigger?.isConnected) {
            trigger.focus();
          }
        }
      }
    });
  }

  protected onAccept(): void {
    this.consentService.accept();
  }

  protected onDecline(): void {
    this.consentService.decline();
  }

  protected onDismiss(): void {
    this.consentService.dismiss();
  }

  protected onPrivacyLinkClick(): void {
    this.consentService.closeBanner();
  }

  protected onDocumentEscape(): void {
    if (this.consentService.bannerOpen()) {
      this.onDismiss();
    }
  }

  private setBannerHeightVar(rawHeight: number): void {
    const height = Math.ceil(rawHeight);
    if (height <= 0 || height === this.lastBannerHeight || typeof document === 'undefined') {
      return;
    }

    document.documentElement.style.setProperty('--terraco-consent-banner-height', `${height}px`);
    this.lastBannerHeight = height;
  }

  private clearBannerHeightVar(): void {
    if (this.lastBannerHeight === null || typeof document === 'undefined') {
      return;
    }

    document.documentElement.style.removeProperty('--terraco-consent-banner-height');
    this.lastBannerHeight = null;
  }
}
