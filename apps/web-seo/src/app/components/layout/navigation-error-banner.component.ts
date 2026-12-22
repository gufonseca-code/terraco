import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  inject,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { FixedBannerOffsetService } from '../../core/fixed-banner-offset.service';
import { NavigationErrorService } from '../../core/navigation-error.service';
import { resolveFallbackLandmark, restoreDialogFocus } from '../shared/dialog.utils';

@Component({
  selector: 'app-navigation-error-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onDocumentEscape($event)',
  },
  template: `
    @if (errorState(); as currentError) {
      <div #bannerContainer class="pointer-events-none fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4">
        <section
          #bannerRef
          role="alert"
          tabindex="-1"
          aria-live="polite"
          aria-labelledby="nav-error-banner-title"
          aria-describedby="nav-error-banner-description"
          animate.enter="terraco-toolbar-enter"
          animate.leave="terraco-toolbar-leave"
          class="pointer-events-auto relative mx-auto w-full max-w-2xl rounded-2xl border border-border-strong/50 bg-canvas p-4 text-ink shadow-floating motion-reduce:animate-none sm:px-6 sm:py-5"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 flex-1 space-y-1">
              <h2
                id="nav-error-banner-title"
                class="font-display text-[1.0625rem] font-medium leading-[1.2] tracking-[-0.02em] text-ink sm:text-[1.125rem]"
              >
                Não foi possível abrir esta página
              </h2>
              <p
                id="nav-error-banner-description"
                class="text-[13px] font-normal leading-[1.5] text-ink-muted"
              >
                @if (currentError.isChunkError) {
                  O site foi atualizado recentemente ou houve uma falha ao carregar os recursos.
                  Recarregue para continuar navegando.
                } @else {
                  Houve uma falha temporária de conexão durante a navegação. Tente novamente para
                  continuar.
                }
              </p>
            </div>

            <button
              type="button"
              (click)="onDismiss()"
              aria-label="Fechar aviso de erro de navegação"
              class="terraco-m3-icon-btn -mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-transparent text-ink-muted transition-colors duration-150 motion-reduce:transition-none hover:border-border-subtle hover:bg-surface hover:text-ink"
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

          <div class="mt-4 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              (click)="onDismiss()"
              class="terraco-m3-tonal-btn inline-flex min-h-[44px] cursor-pointer items-center justify-center border border-border-strong bg-surface px-5 py-2 text-[13px] font-medium leading-[1.3] text-ink hover:bg-elevated"
            >
              Fechar
            </button>

            <button
              type="button"
              (click)="onRetry()"
              class="terraco-btn terraco-btn-moss inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-pill bg-brand px-5 py-2 text-[13px] font-medium leading-[1.3] text-ink-inverse hover:bg-brand-hover"
            >
              {{ currentError.isChunkError ? 'Recarregar página' : 'Tentar novamente' }}
            </button>
          </div>
        </section>
      </div>
    }
  `,
})
export class NavigationErrorBannerComponent {
  private readonly navigationErrorService = inject(NavigationErrorService);
  private readonly fixedBannerOffset = inject(FixedBannerOffsetService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  protected readonly errorState = this.navigationErrorService.error;
  private readonly bannerContainerRef = viewChild<ElementRef<HTMLElement>>('bannerContainer');
  private wasOpen = false;
  private pendingFocusRestore = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.fixedBannerOffset.clearBanner('navigation-error');
    });

    afterRenderEffect((onCleanup) => {
      const isOpen = Boolean(this.errorState());
      const container = this.bannerContainerRef()?.nativeElement;

      if (!isOpen || !container) {
        this.fixedBannerOffset.clearBanner('navigation-error');
        return;
      }

      const cleanup = this.fixedBannerOffset.observeBanner('navigation-error', container);
      onCleanup(cleanup);
    });

    afterRenderEffect(() => {
      const isOpen = Boolean(this.errorState());
      if (isOpen) {
        this.wasOpen = true;
        return;
      }

      if (this.wasOpen) {
        this.wasOpen = false;
        if (this.pendingFocusRestore) {
          this.pendingFocusRestore = false;
          restoreDialogFocus(
            resolveFallbackLandmark(this.document),
            this.document.querySelector<HTMLElement>('.skip-link'),
          );
        }
      }
    });
  }

  protected onRetry(): void {
    const current = this.errorState();
    if (!current) {
      return;
    }

    this.pendingFocusRestore = false;
    this.navigationErrorService.clear();

    if (current.isChunkError) {
      this.reloadPage(current.url);
      return;
    }

    void this.router.navigateByUrl(current.url);
  }

  protected onDismiss(): void {
    this.pendingFocusRestore = true;
    this.navigationErrorService.clear();
  }

  protected onDocumentEscape(event?: Event): void {
    if (event?.defaultPrevented || this.document.querySelector('dialog[open]')) {
      return;
    }
    if (this.errorState()) {
      this.onDismiss();
    }
  }

  protected reloadPage(targetUrl: string): void {
    const win = this.document.defaultView;
    if (!win) {
      return;
    }
    if (targetUrl.startsWith('/') && !targetUrl.startsWith('//')) {
      win.location.assign(targetUrl);
    } else {
      win.location.reload();
    }
  }
}
