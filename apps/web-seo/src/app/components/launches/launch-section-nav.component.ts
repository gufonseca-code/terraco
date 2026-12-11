import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  afterRenderEffect,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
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
  readonly hasOverflowEnd = signal(false);

  private readonly sectionNav = viewChild<ElementRef<HTMLElement>>('sectionNav');
  private readonly sectionNavLinks = viewChildren<ElementRef<HTMLAnchorElement>>('sectionNavLink');

  private ignoreScrollSpyUntil = 0;
  private intersectionObserver: IntersectionObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private readonly observedTargets = new Set<HTMLElement>();
  private scheduledSyncFrameId: number | null = null;
  private scheduledSyncMicrotask = false;
  private destroyed = false;

  constructor() {
    effect(() => {
      this.itemSlug();
      this.ignoreScrollSpyUntil = 0;
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.cancelScheduledReconciliation();
      this.resizeObserver?.disconnect();
      this.resizeObserver = null;
      this.mutationObserver?.disconnect();
      this.mutationObserver = null;
      this.intersectionObserver?.disconnect();
      this.intersectionObserver = null;
      this.observedTargets.clear();
    });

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

      const navEl = this.sectionNav()?.nativeElement;
      if (navEl) {
        const onNavScroll = () => {
          this.updateOverflowState();
        };
        navEl.addEventListener('scroll', onNavScroll, { passive: true });
        this.destroyRef.onDestroy(() => {
          navEl.removeEventListener('scroll', onNavScroll);
        });

        if (typeof ResizeObserver !== 'undefined') {
          this.resizeObserver = new ResizeObserver(() => {
            this.updateOverflowState();
          });
          this.resizeObserver.observe(navEl);
        }

        this.updateOverflowState();
      }

      if (typeof IntersectionObserver === 'undefined') {
        return;
      }

      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          if (typeof performance !== 'undefined' && performance.now() < this.ignoreScrollSpyUntil) {
            return;
          }
          if (this.tryActivateBottomSection()) {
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

      this.reconcileObservedTargets();

      const win = this.document.defaultView;
      if (win) {
        const onWindowScroll = () => {
          this.tryActivateBottomSection();
        };
        win.addEventListener('scroll', onWindowScroll, { passive: true });
        this.destroyRef.onDestroy(() => {
          win.removeEventListener('scroll', onWindowScroll);
        });
      }

      if (typeof MutationObserver !== 'undefined') {
        const mutationRoot = hostEl.parentElement ?? this.document.body;
        if (mutationRoot) {
          this.mutationObserver = new MutationObserver(() => {
            this.scheduleTargetReconciliation();
          });
          this.mutationObserver.observe(mutationRoot, {
            childList: true,
            subtree: true,
          });
        }
      }
    });

    afterRenderEffect(() => {
      this.itemSlug();
      this.hasPilares();
      this.hasEntorno();
      this.hasPlantas();
      this.hasPrice();
      this.hasGallery();
      this.hasOtherLaunches();
      this.hasHowItWorks();
      this.hasFaqs();

      this.reconcileObservedTargets();
      this.updateOverflowState();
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

  private scheduleTargetReconciliation(): void {
    if (
      this.destroyed ||
      !this.intersectionObserver ||
      this.scheduledSyncFrameId !== null ||
      this.scheduledSyncMicrotask
    ) {
      return;
    }

    const win = this.document.defaultView;
    if (win && typeof win.requestAnimationFrame === 'function') {
      this.scheduledSyncFrameId = win.requestAnimationFrame(() => {
        this.scheduledSyncFrameId = null;
        this.reconcileObservedTargets();
      });
      return;
    }

    this.scheduledSyncMicrotask = true;
    queueMicrotask(() => {
      if (!this.scheduledSyncMicrotask) {
        return;
      }
      this.scheduledSyncMicrotask = false;
      this.reconcileObservedTargets();
    });
  }

  private cancelScheduledReconciliation(): void {
    if (this.scheduledSyncFrameId !== null) {
      const win = this.document.defaultView;
      if (win && typeof win.cancelAnimationFrame === 'function') {
        win.cancelAnimationFrame(this.scheduledSyncFrameId);
      }
      this.scheduledSyncFrameId = null;
    }
    this.scheduledSyncMicrotask = false;
  }

  private reconcileObservedTargets(): void {
    this.cancelScheduledReconciliation();

    if (this.destroyed || !this.intersectionObserver) {
      return;
    }

    const nextTargets = new Set<HTMLElement>();
    for (const id of OBSERVED_SECTION_IDS) {
      const node = this.document.getElementById(id);
      if (node) {
        nextTargets.add(node);
      }
    }

    for (const target of Array.from(this.observedTargets)) {
      if (!nextTargets.has(target) || !target.isConnected) {
        this.intersectionObserver.unobserve(target);
        this.observedTargets.delete(target);
      }
    }

    for (const target of nextTargets) {
      if (!this.observedTargets.has(target)) {
        this.intersectionObserver.observe(target);
        this.observedTargets.add(target);
      }
    }
  }

  private updateOverflowState(): void {
    if (this.destroyed) {
      return;
    }
    const navEl = this.sectionNav()?.nativeElement;
    if (!navEl) {
      this.hasOverflowEnd.set(false);
      return;
    }
    const remainingScroll = navEl.scrollWidth - navEl.clientWidth - navEl.scrollLeft;
    this.hasOverflowEnd.set(remainingScroll > 1);
  }

  private isAtBottomOfDocument(): boolean {
    const win = this.document.defaultView;
    const docEl = this.document.documentElement;
    if (!win || !docEl) {
      return false;
    }
    const scrollHeight = docEl.scrollHeight;
    const clientHeight = win.innerHeight || docEl.clientHeight;
    if (scrollHeight <= clientHeight) {
      return false;
    }
    const scrollTop = win.scrollY ?? docEl.scrollTop ?? 0;
    return scrollTop + clientHeight >= scrollHeight - 2;
  }

  private getLastObservedSectionId(): string | null {
    for (let i = OBSERVED_SECTION_IDS.length - 1; i >= 0; i -= 1) {
      const id = OBSERVED_SECTION_IDS[i];
      if (!id) {
        continue;
      }
      const node = this.document.getElementById(id);
      if (node && node.isConnected && this.observedTargets.has(node)) {
        return id;
      }
    }
    return null;
  }

  private tryActivateBottomSection(): boolean {
    if (this.destroyed) {
      return false;
    }
    if (typeof performance !== 'undefined' && performance.now() < this.ignoreScrollSpyUntil) {
      return false;
    }
    if (!this.isAtBottomOfDocument()) {
      return false;
    }
    const lastObservedId = this.getLastObservedSectionId();
    if (!lastObservedId) {
      return false;
    }
    this.activeSection.set(lastObservedId);
    return true;
  }
}
