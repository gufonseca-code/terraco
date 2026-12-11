import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs/operators';
import { FavoritesService, SITE_CONTACT_CHANNELS, UtmService } from '../../core';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import {
  getFocusableElements,
  hasActiveCssTransition,
  restoreFocus,
  trapFocusOnTab,
} from '../shared/dialog.utils';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

interface PrimaryNavItem {
  readonly label: string;
  readonly route: string;
  readonly matchExact?: boolean;
}

const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  { label: 'Início', route: '/', matchExact: true },
  { label: 'Lançamentos', route: '/lancamentos' },
  { label: 'Bairros', route: '/bairros' },
];

@Component({
  selector: 'app-navbar-links',
  imports: [
    RouterLink,
    DialogBackdropDismissDirective,
    M3ButtonDirective,
    M3ChipDirective,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onDocumentEscape()',
  },
  template: `
    <nav
      data-testid="site-navbar"
      aria-label="Navegação principal"
      class="flex w-full items-center justify-end gap-3 md:justify-between md:pl-8"
    >
      <!-- Desktop / Tablet (md+): Clean flat links + integrated WhatsApp link with M3 Expressive shape morphing -->
      <div class="hidden items-center gap-2 md:flex">
        @for (item of primaryItems; track item.route) {
          @let active = isRouteActive(item);
          <a
            [routerLink]="item.route"
            [attr.aria-current]="active ? 'page' : null"
            (click)="closeAllMenus()"
            [class]="
              active
                ? 'terraco-nav-morph type-ui-label inline-flex min-h-[44px] items-center bg-surface px-3.5 py-1.5 text-ink lg:min-h-[38px]'
                : 'terraco-nav-morph type-ui-label inline-flex min-h-[44px] items-center px-3.5 py-1.5 text-ink-muted hover:bg-surface/65 hover:text-ink lg:min-h-[38px]'
            "
          >
            {{ item.label }}
          </a>
        }

        <a
          [href]="whatsappHref()"
          target="_blank"
          rel="noopener noreferrer"
          (click)="closeAllMenus()"
          class="terraco-nav-morph type-ui-label inline-flex min-h-[44px] items-center px-3.5 py-1.5 text-ink-muted hover:bg-surface/65 hover:text-ink lg:min-h-[38px]"
        >
          Falar no WhatsApp
        </a>
      </div>

      <!-- Desktop / Tablet (md+): Live saved comparison trigger (only when > 0) -->
      <div class="hidden items-center gap-3 md:flex">
        @if (favoritesCount() > 0) {
          <button
            type="button"
            data-testid="navbar-favorites-desktop"
            aria-haspopup="dialog"
            (click)="openComparison($event)"
            [attr.aria-label]="favoritesAriaLabel()"
            class="terraco-nav-morph type-ui-meta inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center gap-1.5 border border-border-subtle bg-surface px-3.5 py-1.5 font-medium text-ink hover:bg-surface-container-high"
          >
            <app-icon
              name="heart"
              [filled]="true"
              svgClass="h-3.5 w-3.5 shrink-0 text-highlight-text"
            />
            <span>Comparar</span>
            <span class="type-numeric">{{ favoritesCount() }}</span>
          </button>
        }
      </div>

      <!-- Mobile (< md): Interactive saved comparison pill + Tactile M3E menu trigger -->
      <div class="flex items-center gap-1.5 md:hidden">
        @if (favoritesCount() > 0) {
          <button
            type="button"
            data-testid="navbar-favorites-mobile"
            aria-haspopup="dialog"
            (click)="openComparison($event)"
            [attr.aria-label]="favoritesAriaLabel()"
            class="terraco-nav-morph type-ui-meta inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center gap-1.5 border border-border-subtle bg-surface px-3 py-1.5 font-medium text-ink hover:bg-surface-container-high"
          >
            <app-icon
              name="heart"
              [filled]="true"
              svgClass="h-3.5 w-3.5 shrink-0 text-highlight-text"
            />
            <span>Comparar</span>
            <span class="type-numeric">{{ favoritesCount() }}</span>
          </button>
        }

        <button
          #menuToggleRef
          type="button"
          (click)="toggleMobileMenu($event)"
          [attr.aria-expanded]="mobileMenuOpen()"
          [attr.aria-controls]="mobileMenuOpen() ? 'navbar-mobile-sheet' : null"
          [attr.aria-label]="
            mobileMenuOpen() ? 'Fechar menu de navegação' : 'Abrir menu de navegação'
          "
          class="terraco-nav-menu-trigger cursor-pointer"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            class="h-5 w-5"
          >
            <line
              x1="4"
              y1="8"
              x2="20"
              y2="8"
              class="terraco-m3-burger-line terraco-m3-burger-line--top"
            />
            <line
              x1="4"
              y1="16"
              x2="20"
              y2="16"
              class="terraco-m3-burger-line terraco-m3-burger-line--bottom"
            />
          </svg>
        </button>
      </div>
    </nav>

    <!-- Mobile (< md): Native top-layer modal navigation drawer -->
    <dialog
      #mobileSheetRef
      id="navbar-mobile-sheet"
      tabindex="-1"
      closedby="any"
      aria-label="Menu de navegação"
      appDialogBackdropDismiss
      (appDialogBackdropDismiss)="closeMobileMenu(true)"
      (close)="onMobileDialogClose()"
      (transitionend)="onMobileSheetTransitionEnd($event)"
      (keydown)="onMobileSheetKeydown($event)"
      class="terraco-nav-drawer m-0 ml-auto h-dvh max-h-none w-[82vw] max-w-[320px] flex-col overflow-y-auto rounded-l-[24px] border-0 bg-elevated p-0 text-ink shadow-floating open:flex"
    >
      @if (showMobileMenuContent()) {
        <header class="flex items-center justify-end border-b border-border-subtle px-5 py-4">
          <button
            #closeButtonRef
            type="button"
            appM3Button
            variant="icon"
            (click)="closeMobileMenu(true)"
            aria-label="Fechar menu de navegação"
            class="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-surface text-ink hover:bg-surface-container-high"
          >
            <app-icon name="close" strokeWidth="2.1" svgClass="h-[18px] w-[18px]" />
          </button>
        </header>

        <nav aria-label="Navegação principal" class="flex flex-col gap-1.5 px-4 py-6">
          @for (item of primaryItems; track item.route) {
            @let active = isRouteActive(item);
            <a
              [routerLink]="item.route"
              appM3Chip
              tone="nav"
              [active]="active"
              [attr.aria-current]="active ? 'page' : null"
              (click)="closeAllMenus()"
              class="flex min-h-[48px] items-center rounded-xl px-4 text-base"
            >
              {{ item.label }}
            </a>
          }

          <a
            [href]="whatsappHref()"
            target="_blank"
            rel="noopener noreferrer"
            appM3Chip
            tone="nav"
            [active]="false"
            (click)="closeAllMenus()"
            class="flex min-h-[48px] items-center rounded-xl px-4 text-base"
          >
            Falar no WhatsApp
          </a>
        </nav>
      }
    </dialog>
  `,
})
export class NavbarLinksComponent {
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly favoritesService = inject(FavoritesService);
  private readonly utmService = inject(UtmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly currentUrl = signal<string>(this.router.url);
  private readonly mobileSheetRef = viewChild<ElementRef<HTMLDialogElement>>('mobileSheetRef');
  private readonly menuToggleRef = viewChild<ElementRef<HTMLButtonElement>>('menuToggleRef');

  private wasMobileMenuOpen = false;
  private shouldRestoreFocusOnClose = false;
  private exitCleanupTimer: ReturnType<typeof setTimeout> | null = null;

  readonly primaryItems = PRIMARY_NAV_ITEMS;
  readonly mobileMenuOpen = signal<boolean>(false);
  private readonly contentMounted = signal(false);
  readonly showMobileMenuContent = computed(() => this.mobileMenuOpen() || this.contentMounted());
  readonly mobileOpenChange = output<boolean>();

  readonly favoritesCount = computed(() => this.favoritesService.resolvedFavorites().length);

  readonly favoritesAriaLabel = computed(() => {
    const count = this.favoritesCount();
    return count === 1 ? 'Comparar 1 lançamento salvo' : `Comparar ${count} lançamentos salvos`;
  });

  readonly whatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(SITE_CONTACT_CHANNELS.whatsapp.defaultMessage),
  );

  constructor() {
    afterRenderEffect({
      write: () => {
        const isOpen = this.mobileMenuOpen();
        const dialog = this.mobileSheetRef()?.nativeElement;
        if (!dialog) {
          return;
        }

        if (isOpen) {
          this.clearExitCleanupTimer();
          this.contentMounted.set(true);
          if (!dialog.open) {
            if (typeof dialog.showModal === 'function') {
              dialog.showModal();
            } else {
              dialog.setAttribute('open', '');
            }
          }
          if (!this.wasMobileMenuOpen) {
            this.wasMobileMenuOpen = true;
            const focusable = getFocusableElements(dialog);
            (focusable[0] ?? dialog).focus();
          }
          return;
        }

        if (dialog.open) {
          if (typeof dialog.close === 'function') {
            dialog.close();
          } else {
            dialog.removeAttribute('open');
          }
        }

        if (this.wasMobileMenuOpen) {
          this.wasMobileMenuOpen = false;
          const shouldRestore = this.shouldRestoreFocusOnClose;
          this.shouldRestoreFocusOnClose = false;
          if (shouldRestore && isPlatformBrowser(this.platformId)) {
            restoreFocus(this.menuToggleRef()?.nativeElement);
          }
          // Mantém o conteúdo montado durante a transição de saída para a
          // gaveta deslizar para fora; desmonta quando a transição termina
          // (ou após o fallback de 450ms). Sem transição ativa (ex.: testes,
          // reduced motion), desmonta de imediato.
          if (hasActiveCssTransition(dialog)) {
            this.scheduleExitCleanup();
          } else {
            this.contentMounted.set(false);
          }
        }
      },
    });

    this.destroyRef.onDestroy(() => {
      this.clearExitCleanupTimer();
    });

    this.currentUrl.set(this.router.url);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects || event.url);
        this.closeAllMenus();
      });
  }

  isRouteActive(item: PrimaryNavItem): boolean {
    const cleanUrl = this.currentUrl().split(/[?#]/)[0] || '/';
    if (item.matchExact) {
      return cleanUrl === item.route;
    }
    return cleanUrl.startsWith(item.route);
  }

  toggleMobileMenu(event: Event): void {
    event.stopPropagation();
    if (this.mobileMenuOpen()) {
      this.closeMobileMenu(true);
      return;
    }
    this.shouldRestoreFocusOnClose = false;
    this.mobileMenuOpen.set(true);
    this.mobileOpenChange.emit(true);
  }

  closeMobileMenu(shouldRestoreFocus = false): void {
    if (!this.mobileMenuOpen()) return;
    this.shouldRestoreFocusOnClose = shouldRestoreFocus;
    this.mobileMenuOpen.set(false);
    this.mobileOpenChange.emit(false);
  }

  onMobileDialogClose(): void {
    if (this.mobileMenuOpen()) {
      this.closeMobileMenu(true);
    }
  }

  onMobileSheetTransitionEnd(event: TransitionEvent): void {
    const dialog = this.mobileSheetRef()?.nativeElement;
    if (!dialog || event.target !== dialog || dialog.open || this.mobileMenuOpen()) {
      return;
    }
    this.clearExitCleanupTimer();
    this.contentMounted.set(false);
  }

  private scheduleExitCleanup(): void {
    this.clearExitCleanupTimer();
    this.exitCleanupTimer = setTimeout(() => {
      this.exitCleanupTimer = null;
      if (!this.mobileMenuOpen()) {
        this.contentMounted.set(false);
      }
    }, 450);
  }

  private clearExitCleanupTimer(): void {
    if (this.exitCleanupTimer !== null) {
      clearTimeout(this.exitCleanupTimer);
      this.exitCleanupTimer = null;
    }
  }

  onMobileSheetKeydown(event: KeyboardEvent): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    trapFocusOnTab(event, this.mobileSheetRef()?.nativeElement);
  }

  onDocumentEscape(): void {
    this.closeMobileMenu(true);
  }

  openComparison(event?: Event): void {
    this.closeAllMenus();
    if (this.favoritesCount() === 0) {
      return;
    }
    const opener = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.favoritesService.pendingComparisonOpener.set(opener);
    this.favoritesService.pendingComparisonOpen.set(true);
  }

  closeAllMenus(): void {
    this.closeMobileMenu(false);
  }
}
