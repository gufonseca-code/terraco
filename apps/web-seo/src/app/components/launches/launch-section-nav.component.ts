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
import { FocusNavigationService, ViewportInsetsService, prefersReducedMotion } from '../../core';
import { M3TabDirective } from '../shared/m3-tactile.directives';

const OBSERVED_SECTION_IDS = [
  'sobre',
  'pilares',
  'entorno',
  'plantas',
  'condicoes',
  'galeria',
  'outros-lancamentos',
  'como-funciona',
  'perguntas-frequentes',
  'contato-whatsapp',
] as const;

@Component({
  selector: 'app-launch-section-nav',
  imports: [M3TabDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'sticky top-[var(--terraco-navbar-height,59px)] z-20 block w-full border-b border-border-subtle bg-canvas/95 backdrop-blur-md',
  },
  templateUrl: './launch-section-nav.component.html',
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
  readonly hasHowItWorks = input<boolean>(false);
  readonly hasFaqs = input<boolean>(false);

  readonly activeSection = linkedSignal<string, string>({
    source: this.itemSlug,
    computation: () => 'sobre',
  });

  private readonly sectionNav = viewChild<ElementRef<HTMLElement>>('sectionNav');
  private readonly sectionNavLinks = viewChildren<ElementRef<HTMLAnchorElement>>('sectionNavLink');

  private ignoreScrollSpyUntil = 0;
  private lastSyncedSection: string | null = null;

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
        if (this.lastSyncedSection === null && currentSection === 'sobre') {
          this.lastSyncedSection = currentSection;
          return null;
        }
        if (currentSection === this.lastSyncedSection) {
          return null;
        }
        const navEl = this.sectionNav()?.nativeElement;
        const activeEl = this.sectionNavLinks().find(
          (ref) => ref.nativeElement.dataset['sectionId'] === currentSection,
        )?.nativeElement;
        if (!navEl || !activeEl) {
          return null;
        }
        this.lastSyncedSection = currentSection;
        const reducedMotion = prefersReducedMotion();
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
