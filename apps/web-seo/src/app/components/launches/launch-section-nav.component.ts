import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  linkedSignal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { FocusNavigationService, ViewportInsetsService } from '../../core';
import { M3ChipDirective } from '../shared/m3-tactile.directives';

const OBSERVED_SECTION_IDS = [
  'sobre',
  'pilares',
  'entorno',
  'plantas',
  'condicoes',
  'galeria',
  'outros-lancamentos',
] as const;

@Component({
  selector: 'app-launch-section-nav',
  imports: [M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'sticky top-[var(--terraco-navbar-height,59px)] z-20 block w-full border-b border-border-subtle bg-canvas/95 py-2 backdrop-blur-md sm:py-2.5',
  },
  template: `
    <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      <nav
        #sectionNav
        aria-label="Seções do empreendimento"
        class="terraco-no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-pill border border-border-subtle bg-elevated/95 p-1.5 shadow-chip"
      >
        <a
          #sectionNavLink
          data-section-id="sobre"
          href="#sobre"
          appM3Chip
          tone="nav"
          [active]="activeSection() === 'sobre'"
          (click)="scrollToSection($event, 'sobre')"
          [attr.aria-current]="activeSection() === 'sobre' ? 'true' : null"
          class="inline-flex min-h-[44px] shrink-0 items-center px-3.5 py-1 text-ui-meta whitespace-nowrap sm:min-h-[38px]"
        >
          Sobre
        </a>
        @if (hasPilares()) {
          <a
            #sectionNavLink
            data-section-id="pilares"
            href="#pilares"
            appM3Chip
            tone="nav"
            [active]="activeSection() === 'pilares'"
            (click)="scrollToSection($event, 'pilares')"
            [attr.aria-current]="activeSection() === 'pilares' ? 'true' : null"
            class="inline-flex min-h-[44px] shrink-0 items-center px-3.5 py-1 text-ui-meta whitespace-nowrap sm:min-h-[38px]"
          >
            Estrutura &amp; Lazer
          </a>
        }
        @if (hasEntorno()) {
          <a
            #sectionNavLink
            data-section-id="entorno"
            href="#entorno"
            appM3Chip
            tone="nav"
            [active]="activeSection() === 'entorno'"
            (click)="scrollToSection($event, 'entorno')"
            [attr.aria-current]="activeSection() === 'entorno' ? 'true' : null"
            class="inline-flex min-h-[44px] shrink-0 items-center px-3.5 py-1 text-ui-meta whitespace-nowrap sm:min-h-[38px]"
          >
            Entorno
          </a>
        }
        @if (hasPlantas()) {
          <a
            #sectionNavLink
            data-section-id="plantas"
            href="#plantas"
            appM3Chip
            tone="nav"
            [active]="activeSection() === 'plantas'"
            (click)="scrollToSection($event, 'plantas')"
            [attr.aria-current]="activeSection() === 'plantas' ? 'true' : null"
            class="inline-flex min-h-[44px] shrink-0 items-center px-3.5 py-1 text-ui-meta whitespace-nowrap sm:min-h-[38px]"
          >
            Plantas
          </a>
        }
        <a
          #sectionNavLink
          data-section-id="condicoes"
          href="#condicoes"
          appM3Chip
          tone="nav"
          [active]="activeSection() === 'condicoes'"
          (click)="scrollToSection($event, 'condicoes')"
          [attr.aria-current]="activeSection() === 'condicoes' ? 'true' : null"
          class="inline-flex min-h-[44px] shrink-0 items-center px-3.5 py-1 text-ui-meta whitespace-nowrap sm:min-h-[38px]"
        >
          {{ hasPrice() ? 'Simulador' : 'Tabela' }}
        </a>
        @if (hasGallery()) {
          <a
            #sectionNavLink
            data-section-id="galeria"
            href="#galeria"
            appM3Chip
            tone="nav"
            [active]="activeSection() === 'galeria'"
            (click)="scrollToSection($event, 'galeria')"
            [attr.aria-current]="activeSection() === 'galeria' ? 'true' : null"
            class="inline-flex min-h-[44px] shrink-0 items-center px-3.5 py-1 text-ui-meta whitespace-nowrap sm:min-h-[38px]"
          >
            Galeria
          </a>
        }
        @if (hasOtherLaunches()) {
          <a
            #sectionNavLink
            data-section-id="outros-lancamentos"
            href="#outros-lancamentos"
            appM3Chip
            tone="nav"
            [active]="activeSection() === 'outros-lancamentos'"
            (click)="scrollToSection($event, 'outros-lancamentos')"
            [attr.aria-current]="activeSection() === 'outros-lancamentos' ? 'true' : null"
            class="inline-flex min-h-[44px] shrink-0 items-center px-3.5 py-1 text-ui-meta whitespace-nowrap sm:min-h-[38px]"
          >
            Comparar em BH
          </a>
        }
      </nav>
    </div>
  `,
})
export class LaunchSectionNavComponent {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly viewportInsets = inject(ViewportInsetsService);
  private readonly focusNavigation = inject(FocusNavigationService);

  readonly itemSlug = input.required<string>();
  readonly hasPilares = input<boolean>(false);
  readonly hasEntorno = input<boolean>(false);
  readonly hasPlantas = input<boolean>(false);
  readonly hasPrice = input<boolean>(false);
  readonly hasGallery = input<boolean>(false);
  readonly hasOtherLaunches = input<boolean>(false);

  readonly activeSection = linkedSignal<string, string>({
    source: this.itemSlug,
    computation: () => 'sobre',
  });

  private readonly sectionNav = viewChild<ElementRef<HTMLElement>>('sectionNav');
  private readonly sectionNavLinks = viewChildren<ElementRef<HTMLAnchorElement>>('sectionNavLink');

  private ignoreScrollSpyUntil = 0;

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      const hostEl = this.hostRef.nativeElement;
      const stopObservingInset = this.viewportInsets.observeElement('section-nav', 'top', hostEl, {
        fallbackHeightPx: 72,
        includeStickyTop: true,
        stickyContainer: hostEl,
      });

      this.destroyRef.onDestroy(() => {
        stopObservingInset?.();
      });

      if (typeof IntersectionObserver === 'undefined') {
        return;
      }

      const targets = OBSERVED_SECTION_IDS.map((id) => this.document.getElementById(id)).filter(
        (node): node is HTMLElement => Boolean(node),
      );

      if (targets.length === 0) {
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (typeof performance !== 'undefined' && performance.now() < this.ignoreScrollSpyUntil) {
            return;
          }
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible[0]?.target.id) {
            this.activeSection.set(visible[0].target.id);
          }
        },
        { rootMargin: '-18% 0px -62% 0px', threshold: 0 },
      );

      for (const target of targets) {
        observer.observe(target);
      }

      this.destroyRef.onDestroy(() => {
        observer.disconnect();
      });
    });

    afterRenderEffect({
      earlyRead: () => {
        const currentSection = this.activeSection();
        const navEl = this.sectionNav()?.nativeElement;
        const activeEl = this.sectionNavLinks().find(
          (ref) => ref.nativeElement.dataset['sectionId'] === currentSection,
        )?.nativeElement;
        if (!navEl || !activeEl) {
          return null;
        }
        const reducedMotion =
          typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
            : false;
        const targetLeft = activeEl.offsetLeft - navEl.clientWidth / 2 + activeEl.offsetWidth / 2;
        return {
          navEl,
          left: Math.max(0, targetLeft),
          behavior: (reducedMotion ? 'auto' : 'smooth') as ScrollBehavior,
        };
      },
      write: (scrollTarget) => {
        const target = scrollTarget();
        if (!target?.navEl || typeof target.navEl.scrollTo !== 'function') {
          return;
        }
        target.navEl.scrollTo({
          left: target.left,
          behavior: target.behavior,
        });
      },
    });
  }

  scrollToSection(event: MouseEvent, sectionId: string): void {
    event.preventDefault();
    this.activeSection.set(sectionId);
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    if (typeof performance !== 'undefined') {
      this.ignoreScrollSpyUntil = performance.now() + 900;
    }

    const getStickyOffset = (): number => {
      const sharedTopInset = this.viewportInsets.topInset();
      return sharedTopInset > 0
        ? sharedTopInset + 24
        : (this.sectionNav()?.nativeElement.getBoundingClientRect().height ?? 50) + 92;
    };

    this.focusNavigation.jumpToTarget(sectionId, {
      offset: getStickyOffset,
      settleDelayMs: 550,
    });
  }
}
