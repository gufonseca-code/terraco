import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsentService } from '../../core/consent.service';
import { CONSENT_BANNER_INSET_ID, ViewportInsetsService } from '../../core/viewport-insets.service';
import { captureActiveElement, getPageFocusFallback, restoreFocus } from '../shared/dialog.utils';

@Component({
  selector: 'app-consent-banner',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onDocumentEscape()',
  },
  template: `
    @if (consentService.bannerOpen()) {
      <div
        #bannerWrapper
        class="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-4 sm:pt-4 sm:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
      >
        <section
          #bannerRef
          role="region"
          tabindex="-1"
          aria-labelledby="consent-banner-title"
          aria-describedby="consent-banner-description"
          (keydown.escape)="onDismiss()"
          animate.enter="terraco-toolbar-enter"
          animate.leave="terraco-toolbar-leave"
          class="pointer-events-auto relative mx-auto w-full max-w-xl rounded-xl border border-border-strong/50 bg-canvas p-3.5 text-ink shadow-floating outline-none motion-reduce:animate-none sm:flex sm:items-end sm:justify-between sm:gap-4 sm:p-4"
        >
          <button
            type="button"
            (click)="onDismiss()"
            aria-label="Fechar aviso de cookies"
            class="terraco-m3-icon-btn absolute right-2.5 top-2.5 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center border border-transparent text-ink-muted hover:border-border-subtle hover:bg-surface hover:text-ink"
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

          <div class="min-w-0 flex-1">
            <h2
              id="consent-banner-title"
              class="pr-9 font-display text-[1.0625rem] font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:pr-0 sm:text-[1.125rem]"
            >
              Seus dados, sua escolha
            </h2>

            <p
              id="consent-banner-description"
              class="mt-1.5 text-[13px] font-normal leading-[1.45] text-ink-muted sm:mt-1"
            >
              Usamos cookies de medição para entender como o site é usado e melhorar os lançamentos
              que mostramos. Nada é carregado antes da sua escolha. Saiba mais na nossa
              <a
                routerLink="/privacidade"
                class="font-medium text-brand underline decoration-brand/40 underline-offset-4 transition-colors duration-150 motion-reduce:transition-none hover:text-brand-hover hover:decoration-brand-hover"
              >
                Política de Privacidade</a
              >.
            </p>
          </div>

          <div class="mt-3 flex shrink-0 items-center gap-2 sm:mt-0">
            <button
              type="button"
              (click)="onDecline()"
              class="terraco-m3-tonal-btn inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center border border-border-strong bg-surface px-4 py-2 text-[13px] font-medium leading-[1.3] text-ink hover:bg-elevated sm:flex-none"
            >
              Recusar
            </button>

            <button
              type="button"
              (click)="onAccept()"
              class="terraco-btn inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center bg-ink px-4 py-2 text-[13px] font-medium leading-[1.3] text-ink-inverse hover:bg-ink/90 sm:flex-none"
            >
              Aceitar
            </button>
          </div>
        </section>
      </div>
    }
  `,
})
export class ConsentBannerComponent {
  protected readonly consentService = inject(ConsentService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewportInsets = inject(ViewportInsetsService);
  private readonly bannerRef = viewChild<ElementRef<HTMLElement>>('bannerRef');
  private readonly bannerWrapper = viewChild<ElementRef<HTMLElement>>('bannerWrapper');
  private wasOpen = false;
  private previousFocus: HTMLElement | null = null;
  private stopObservingInset: (() => void) | null = null;
  private observedElement: HTMLElement | null = null;

  constructor() {
    afterRenderEffect(() => {
      const isOpen = this.consentService.bannerOpen();
      const element = this.bannerRef()?.nativeElement ?? null;
      const wrapper = this.bannerWrapper()?.nativeElement ?? null;

      if (isOpen && element) {
        if (!this.wasOpen) {
          const active = captureActiveElement();
          this.previousFocus = active && !element.contains(active) ? active : null;
          element.focus({ preventScroll: true });
          this.wasOpen = true;
        }

        if (isPlatformBrowser(this.platformId) && this.observedElement !== element) {
          this.stopObservingInset?.();
          this.observedElement = element;
          this.stopObservingInset = this.viewportInsets.observeElement(
            CONSENT_BANNER_INSET_ID,
            'bottom',
            element,
            {
              fallbackHeightPx: 120,
              marginElement: wrapper,
            },
          );
        }
      } else {
        this.wasOpen = false;
        this.clearInsetObservation();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearInsetObservation();
    });
  }

  private clearInsetObservation(): void {
    this.stopObservingInset?.();
    this.stopObservingInset = null;
    this.observedElement = null;
  }

  protected onAccept(): void {
    this.consentService.accept();
    this.restorePreviousFocus();
  }

  protected onDecline(): void {
    this.consentService.decline();
    this.restorePreviousFocus();
  }

  protected onDismiss(): void {
    this.consentService.dismiss();
    this.restorePreviousFocus();
  }

  protected onDocumentEscape(): void {
    if (this.consentService.bannerOpen()) {
      this.onDismiss();
    }
  }

  private restorePreviousFocus(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const target = this.previousFocus;
    this.previousFocus = null;
    restoreFocus(target, () => getPageFocusFallback(), { preventScroll: true });
  }
}
