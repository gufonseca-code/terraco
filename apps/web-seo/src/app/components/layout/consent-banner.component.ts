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
import { prefersReducedMotion } from '../../core/motion.utils';
import { CONSENT_BANNER_INSET_ID, ViewportInsetsService } from '../../core/viewport-insets.service';
import { captureActiveElement, getPageFocusFallback, restoreFocus } from '../shared/dialog.utils';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

const BANNER_LEAVE_DURATION_MS = 200;

@Component({
  selector: 'app-consent-banner',
  imports: [RouterLink, M3ButtonDirective, TerracoIconComponent],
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
          class="pointer-events-auto mx-auto w-full max-w-2xl rounded-xl border border-border-strong/50 bg-canvas px-3 py-2 text-ink shadow-floating motion-reduce:animate-none sm:px-5 sm:py-3"
        >
          <div
            class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:flex sm:items-center sm:gap-2.5"
          >
            <h2
              id="consent-banner-title"
              class="col-start-1 row-start-1 type-heading-sm min-w-0 text-ink"
            >
              Seus dados, sua escolha
            </h2>

            @if (consentService.status() !== 'pending') {
              <span
                data-testid="consent-banner-status"
                class="col-span-2 row-start-2 justify-self-start type-ui-micro inline-flex items-center rounded-pill px-2.5 py-0.5 font-medium"
                [class.bg-brand-soft]="consentService.status() === 'accepted'"
                [class.text-brand]="consentService.status() === 'accepted'"
                [class.bg-surface]="consentService.status() === 'declined'"
                [class.text-ink-muted]="consentService.status() === 'declined'"
              >
                Status atual: {{ consentService.statusLabel() }}
              </span>
            }

            <button
              type="button"
              appM3Button
              variant="icon"
              (click)="onDismiss()"
              aria-label="Fechar aviso de cookies"
              class="col-start-2 row-start-1 justify-self-end sm:ml-auto -mr-2 -my-2 inline-flex h-11 w-11 shrink-0 items-center justify-center border border-transparent text-ink-muted hover:border-border-subtle hover:bg-surface hover:text-ink"
            >
              <app-icon name="close" svgClass="h-4 w-4" />
            </button>
          </div>

          <p
            id="consent-banner-description"
            class="mt-0.5 type-ui-meta font-normal leading-tight text-ink-muted sm:mt-1 sm:leading-snug"
          >
            Usamos cookies de medição (Google Analytics 4) e marketing (Meta Pixel) para entender o
            uso do site e medir campanhas. Ferramentas opcionais de medição e marketing só são
            carregadas após o seu aceite. Saiba mais na nossa
            <a
              routerLink="/privacidade"
              class="font-medium text-brand underline decoration-brand/40 underline-offset-4 transition-colors duration-150 motion-reduce:transition-none hover:text-brand-hover hover:decoration-brand-hover"
            >
              Política de Privacidade</a
            >.
          </p>

          <div class="mt-2 flex items-center gap-2 sm:mt-2.5 sm:justify-end">
            <button
              type="button"
              appM3Button
              variant="outline"
              [active]="consentService.status() === 'declined'"
              [attr.aria-pressed]="consentService.status() === 'declined' ? 'true' : 'false'"
              (click)="onDecline()"
              class="type-ui-meta inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 px-4 py-2 hover:bg-elevated sm:flex-none"
            >
              @if (consentService.status() === 'declined') {
                <app-icon name="check" svgClass="h-3.5 w-3.5 shrink-0" />
              }
              Recusar
            </button>

            <button
              type="button"
              appM3Button
              variant="ink"
              [attr.aria-pressed]="consentService.status() === 'accepted' ? 'true' : 'false'"
              (click)="onAccept()"
              class="type-ui-meta inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 px-4 py-2 sm:flex-none"
            >
              @if (consentService.status() === 'accepted') {
                <app-icon name="check" svgClass="h-3.5 w-3.5 shrink-0" />
              }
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
  private shouldRestoreFocusOnClose = false;
  private previousFocus: HTMLElement | null = null;
  private stopObservingInset: (() => void) | null = null;
  private observedElement: HTMLElement | null = null;
  private cancelPendingInsetTeardown: (() => void) | null = null;

  constructor() {
    afterRenderEffect(() => {
      const isOpen = this.consentService.bannerOpen();
      const openedByUser = this.consentService.bannerOpenedByUser();
      const element = this.bannerRef()?.nativeElement ?? null;
      const wrapper = this.bannerWrapper()?.nativeElement ?? null;

      if (isOpen && element) {
        this.cancelScheduledInsetTeardown();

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
              marginProperty: 'paddingTop',
            },
          );
        }

        if (openedByUser && !this.shouldRestoreFocusOnClose) {
          const active = captureActiveElement();
          this.previousFocus = active && !element.contains(active) ? active : null;
          element.focus({ preventScroll: true });
          this.shouldRestoreFocusOnClose = true;
        }
      } else {
        this.shouldRestoreFocusOnClose = false;
        this.scheduleInsetTeardown();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearInsetObservation();
    });
  }

  private scheduleInsetTeardown(): void {
    if (!this.stopObservingInset) {
      return;
    }

    if (!isPlatformBrowser(this.platformId) || prefersReducedMotion()) {
      this.clearInsetObservation();
      return;
    }

    if (this.cancelPendingInsetTeardown) {
      return;
    }

    const leavingElement = this.observedElement;
    const finish = (): void => {
      this.clearInsetObservation();
    };

    const handleAnimationEnd = (event: Event): void => {
      if (event.target === leavingElement) {
        finish();
      }
    };

    leavingElement?.addEventListener('animationend', handleAnimationEnd);
    const timerId = window.setTimeout(finish, BANNER_LEAVE_DURATION_MS);

    this.cancelPendingInsetTeardown = () => {
      leavingElement?.removeEventListener('animationend', handleAnimationEnd);
      window.clearTimeout(timerId);
    };
  }

  private cancelScheduledInsetTeardown(): void {
    this.cancelPendingInsetTeardown?.();
    this.cancelPendingInsetTeardown = null;
  }

  private clearInsetObservation(): void {
    this.cancelScheduledInsetTeardown();
    this.stopObservingInset?.();
    this.stopObservingInset = null;
    this.observedElement = null;
  }

  protected onAccept(): void {
    const shouldRestore = this.shouldRestoreFocusOnClose;
    this.shouldRestoreFocusOnClose = false;
    this.consentService.accept();
    if (shouldRestore) {
      this.restorePreviousFocus();
    } else {
      this.previousFocus = null;
    }
  }

  protected onDecline(): void {
    const shouldRestore = this.shouldRestoreFocusOnClose;
    this.shouldRestoreFocusOnClose = false;
    this.consentService.decline();
    if (shouldRestore) {
      this.restorePreviousFocus();
    } else {
      this.previousFocus = null;
    }
  }

  protected onDismiss(): void {
    const shouldRestore = this.shouldRestoreFocusOnClose;
    this.shouldRestoreFocusOnClose = false;
    this.consentService.dismiss();
    if (shouldRestore) {
      this.restorePreviousFocus();
    } else {
      this.previousFocus = null;
    }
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
