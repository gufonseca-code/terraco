import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NAVBAR_INSET_ID, ViewportInsetsService } from '../../core';
import { MAIN_CONTENT_ID } from './layout.constants';
import { NavbarLinksComponent } from './navbar-links.component';
import { TerracoLogoComponent } from './terraco-logo.component';

const SCROLL_THRESHOLD_PX = 12;

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, TerracoLogoComponent, NavbarLinksComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'sticky top-0 z-30 block',
  },
  template: `
    <header
      #headerRef
      data-testid="site-header"
      [attr.data-scrolled]="isScrolled() || mobileMenuOpen()"
      [class]="
        isScrolled() || mobileMenuOpen()
          ? 'border-b border-border-subtle bg-canvas/90 backdrop-blur-md transition-[background-color,border-color] duration-200 motion-reduce:transition-none'
          : 'border-b border-transparent bg-canvas transition-[background-color,border-color] duration-200 motion-reduce:transition-none'
      "
    >
      <div
        class="relative mx-auto flex min-h-[58px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"
      >
        <a
          [routerLink]="[]"
          [fragment]="skipTargetId()"
          queryParamsHandling="preserve"
          (click)="focusSkipTarget()"
          class="skip-link"
        >
          Pular para o conteúdo
        </a>
        <app-terraco-logo [animate]="animateLogo()" />
        <app-navbar-links
          [suppressActiveNav]="suppressActiveNav()"
          (mobileOpenChange)="mobileMenuOpen.set($event)"
          class="flex flex-1 items-center justify-end"
        />
      </div>
    </header>
  `,
})
export class NavbarComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewportInsets = inject(ViewportInsetsService);
  private readonly headerRef = viewChild<ElementRef<HTMLElement>>('headerRef');

  readonly animateLogo = input<boolean>(false);
  readonly skipTargetId = input<string>(MAIN_CONTENT_ID);
  readonly suppressActiveNav = input<boolean>(false);
  readonly mobileMenuOpen = signal<boolean>(false);
  readonly isScrolled = signal<boolean>(false);

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      const headerEl = this.headerRef()?.nativeElement;
      const stopObservingInset = headerEl
        ? this.viewportInsets.observeElement(NAVBAR_INSET_ID, 'top', headerEl, {
            fallbackHeightPx: 59,
          })
        : null;

      const updateScroll = (): void => {
        const next = window.scrollY > SCROLL_THRESHOLD_PX;
        if (next !== this.isScrolled()) {
          this.isScrolled.set(next);
        }
      };

      updateScroll();
      window.addEventListener('scroll', updateScroll, { passive: true });
      this.destroyRef.onDestroy(() => {
        stopObservingInset?.();
        window.removeEventListener('scroll', updateScroll);
      });
    });
  }

  protected focusSkipTarget(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const target = this.document.getElementById(this.skipTargetId());
    target?.focus();
  }
}
