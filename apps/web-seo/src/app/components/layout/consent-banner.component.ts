import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsentService } from '../../core/consent.service';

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
        class="pointer-events-none fixed inset-x-0 bottom-0 z-50 p-3 sm:p-5"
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
          class="pointer-events-auto mx-auto w-full max-w-2xl rounded-xl border border-border-strong/50 bg-canvas p-5 text-ink shadow-floating outline-none motion-reduce:animate-none sm:p-6"
        >
          <div class="flex items-start justify-between gap-4">
            <h2
              id="consent-banner-title"
              class="font-display text-[1.25rem] font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:text-[1.375rem]"
            >
              Seus dados, sua escolha
            </h2>

            <button
              type="button"
              (click)="onDismiss()"
              aria-label="Fechar aviso de cookies"
              class="terraco-m3-icon-btn -mr-1.5 -mt-1.5 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-transparent text-ink-muted hover:border-border-subtle hover:bg-surface hover:text-ink"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="h-5 w-5"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <p
            id="consent-banner-description"
            class="mt-2.5 text-[14px] font-normal leading-[1.55] text-ink-muted sm:text-[15px]"
          >
            Usamos cookies de medição para entender como o site é usado e
            melhorar os lançamentos que mostramos. Nada é carregado antes da sua
            escolha. Saiba mais na nossa
            <a
              routerLink="/privacidade"
              class="font-medium text-brand underline decoration-brand/40 underline-offset-4 transition-colors duration-150 motion-reduce:transition-none hover:text-brand-hover hover:decoration-brand-hover"
            >
              Política de Privacidade</a
            >.
          </p>

          <div
            class="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3"
          >
            <button
              type="button"
              (click)="onDecline()"
              class="terraco-m3-tonal-btn inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center border border-border-strong bg-surface px-6 py-2.5 text-[14px] font-medium leading-[1.35] text-ink hover:bg-elevated sm:w-auto sm:min-w-[136px]"
            >
              Recusar
            </button>

            <button
              type="button"
              (click)="onAccept()"
              class="terraco-btn inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center bg-action px-6 py-2.5 text-[14px] font-medium leading-[1.35] text-white hover:bg-action-hover sm:w-auto sm:min-w-[136px]"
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
  private readonly bannerRef =
    viewChild<ElementRef<HTMLElement>>('bannerRef');
  private wasOpen = false;

  constructor() {
    afterRenderEffect(() => {
      const isOpen = this.consentService.bannerOpen();
      const element = this.bannerRef()?.nativeElement;

      if (isOpen && element) {
        if (!this.wasOpen) {
          element.focus({ preventScroll: true });
          this.wasOpen = true;
        }
      } else if (!isOpen) {
        this.wasOpen = false;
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

  protected onDocumentEscape(): void {
    if (this.consentService.bannerOpen()) {
      this.onDismiss();
    }
  }
}
