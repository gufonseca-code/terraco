import { DOCUMENT, isPlatformBrowser } from '@angular/common';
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
import {
  closeModalDialog,
  getDialogFocusableElements,
  resolveFallbackLandmark,
  restoreDialogFocus,
} from '../shared/dialog.utils';
import { M3ChipDirective } from '../shared/m3-tactile.directives';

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
  imports: [RouterLink, M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  template: `
    <nav
      data-testid="site-navbar"
      aria-label="Navegação principal"
      class="flex w-full items-center justify-end gap-3 md:justify-between md:pl-8"
    >
      <!-- Desktop (md+): Clean flat links + integrated Contato link with M3 Expressive shape morphing -->
      <div class="hidden items-center gap-2 md:flex">
        @for (item of primaryItems; track item.route) {
          @let active = isRouteActive(item);
          <a
            [routerLink]="item.route"
            [attr.aria-current]="active ? 'page' : null"
            (click)="closeAllMenus()"
            [class]="
              active
                ? 'terraco-nav-morph inline-flex min-h-[44px] items-center bg-surface px-3.5 py-1.5 text-[14px] font-semibold leading-[1.35] text-ink'
                : 'terraco-nav-morph inline-flex min-h-[44px] items-center px-3.5 py-1.5 text-[14px] font-medium leading-[1.35] text-ink-muted hover:bg-surface/65 hover:text-ink'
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
          class="terraco-nav-morph inline-flex min-h-[44px] items-center px-3.5 py-1.5 text-[14px] font-medium leading-[1.35] text-ink-muted hover:bg-surface/65 hover:text-ink"
        >
          Contato
        </a>
      </div>

      <!-- Desktop (md+): Live saved signal (only when > 0) -->
      <div class="hidden items-center gap-3 md:flex">
        @if (favoritesCount() > 0) {
          @let compararActive = isCompararActive();
          <a
            routerLink="/comparar"
            data-testid="navbar-favorites-desktop"
            [attr.aria-current]="compararActive ? 'page' : null"
            (click)="closeAllMenus()"
            [attr.aria-label]="
              favoritesCount() === 1
                ? 'Comparar 1 lançamento salvo'
                : 'Comparar ' + favoritesCount() + ' lançamentos salvos'
            "
            [class]="
              compararActive
                ? 'terraco-nav-morph inline-flex min-h-[44px] items-center gap-1.5 bg-surface px-3 py-1.5 text-[13px] font-semibold leading-[1.35] text-ink tabular-nums'
                : 'terraco-nav-morph inline-flex min-h-[44px] items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium leading-[1.35] text-ink-muted tabular-nums hover:bg-surface hover:text-ink'
            "
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="currentColor"
              class="h-3.5 w-3.5 shrink-0 text-highlight"
            >
              <path
                d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
              />
            </svg>
            <span>{{ favoritesCount() }}</span>
          </a>
        }
      </div>

      <!-- Mobile (< md): Optional live saved count + Tactile M3E menu trigger -->
      <div class="flex items-center gap-1.5 md:hidden">
        @if (favoritesCount() > 0) {
          @let compararActive = isCompararActive();
          <a
            routerLink="/comparar"
            data-testid="navbar-favorites-mobile"
            [attr.aria-current]="compararActive ? 'page' : null"
            (click)="closeAllMenus()"
            [attr.aria-label]="
              favoritesCount() === 1
                ? 'Comparar 1 lançamento salvo'
                : 'Comparar ' + favoritesCount() + ' lançamentos salvos'
            "
            [class]="
              compararActive
                ? 'terraco-nav-morph inline-flex h-11 items-center gap-1 bg-surface px-3 text-[13px] font-semibold text-ink tabular-nums'
                : 'terraco-nav-morph inline-flex h-11 items-center gap-1 px-3 text-[13px] font-medium text-ink tabular-nums hover:bg-surface/80'
            "
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="currentColor"
              class="h-3.5 w-3.5 shrink-0 text-highlight"
            >
              <path
                d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
              />
            </svg>
            <span>{{ favoritesCount() }}</span>
          </a>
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
          class="terraco-nav-menu-trigger !h-11 !w-11 cursor-pointer"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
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

    <!-- Mobile (< md): Explicit layered backdrop below header (z-20) + expressive floating drawer (z-30) -->
    @if (mobileMenuOpen()) {
      <div
        data-testid="navbar-mobile-backdrop"
        aria-hidden="true"
        (click)="onBackdropClick()"
        class="terraco-mobile-sheet-backdrop fixed inset-x-0 top-[59px] bottom-0 z-20 md:hidden"
      ></div>
    }

    <dialog
      #mobileSheetRef
      id="navbar-mobile-sheet"
      aria-label="Menu de navegação"
      (close)="onMobileSheetClose()"
      class="terraco-mobile-sheet-dialog fixed inset-x-4 top-[67px] z-30 m-0 w-[calc(100%-2rem)] max-w-none rounded-[20px] border border-[#1C1B19]/10 bg-[#FAF8F4] p-4 text-ink shadow-floating sm:inset-x-6 sm:w-[calc(100%-3rem)] md:hidden"
    >
      @if (mobileMenuOpen()) {
        <div class="mb-1.5 flex items-center justify-between px-1 pb-2">
          <span class="text-sm font-medium tracking-wide text-ink-muted">Menu</span>
          <button
            type="button"
            data-testid="navbar-mobile-close"
            (click)="closeMobileMenu(true)"
            aria-label="Fechar menu de navegação"
            class="terraco-m3-icon-btn inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center border border-border-subtle bg-canvas text-ink hover:border-ink/25 hover:bg-surface"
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

        <div class="space-y-1">
          @for (item of primaryItems; track item.route) {
            @let active = isRouteActive(item);
            <a
              [href]="item.route"
              appM3Chip
              tone="nav"
              [active]="active"
              [attr.aria-current]="active ? 'page' : null"
              (click)="navigateFromMobileSheet($event, [item.route])"
              class="flex min-h-11 items-center px-3.5 py-2.5 text-[15px]"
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
            class="flex min-h-11 items-center px-3.5 py-2.5 text-[15px]"
          >
            Contato
          </a>
        </div>
      }
    </dialog>
  `,
})
export class NavbarLinksComponent {
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly favoritesService = inject(FavoritesService);
  private readonly utmService = inject(UtmService);
  private readonly currentUrl = signal<string>(this.router.url);
  private readonly focusRestoreRequest = signal(0);
  private readonly mobileSheetRef = viewChild<ElementRef<HTMLDialogElement>>('mobileSheetRef');
  private readonly menuToggleRef = viewChild<ElementRef<HTMLButtonElement>>('menuToggleRef');

  private pendingNavTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldRestoreFocusOnClose = false;

  readonly primaryItems = PRIMARY_NAV_ITEMS;
  readonly mobileMenuOpen = signal<boolean>(false);
  readonly mobileOpenChange = output<boolean>();

  readonly favoritesCount = computed(() => this.favoritesService.favorites().length);

  readonly whatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(SITE_CONTACT_CHANNELS.whatsapp.defaultMessage),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.pendingNavTimer !== null) {
        clearTimeout(this.pendingNavTimer);
        this.pendingNavTimer = null;
      }
    });

    if (isPlatformBrowser(this.platformId) && typeof window.matchMedia === 'function') {
      const desktopMediaQuery = window.matchMedia('(min-width: 768px)');
      if (desktopMediaQuery && typeof desktopMediaQuery.addEventListener === 'function') {
        const onDesktopMediaChange = (event: MediaQueryListEvent): void => {
          if (event.matches && this.mobileMenuOpen()) {
            this.closeMobileMenu(false);
          }
        };

        desktopMediaQuery.addEventListener('change', onDesktopMediaChange);
        this.destroyRef.onDestroy(() => {
          if (typeof desktopMediaQuery.removeEventListener === 'function') {
            desktopMediaQuery.removeEventListener('change', onDesktopMediaChange);
          }
        });
      }
    }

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

    afterRenderEffect({
      write: () => {
        const dialog = this.mobileSheetRef()?.nativeElement;
        if (!dialog) {
          return;
        }

        if (this.mobileMenuOpen()) {
          if (!dialog.open) {
            if (typeof dialog.show === 'function') {
              dialog.show();
            } else {
              dialog.setAttribute('open', '');
            }
            const firstFocusable = getDialogFocusableElements(dialog)[0] ?? null;
            firstFocusable?.focus();
          }
        } else {
          closeModalDialog(dialog);
        }
      },
    });

    let handledFocusRequest = 0;
    afterRenderEffect({
      write: () => {
        const request = this.focusRestoreRequest();
        if (request === handledFocusRequest || this.mobileMenuOpen()) {
          return;
        }
        handledFocusRequest = request;
        restoreDialogFocus(this.menuToggleRef()?.nativeElement);
      },
    });
  }

  isRouteActive(item: PrimaryNavItem): boolean {
    const cleanUrl = this.currentUrl().split(/[?#]/)[0] || '/';
    if (item.matchExact) {
      return cleanUrl === item.route;
    }
    return cleanUrl.startsWith(item.route);
  }

  isCompararActive(): boolean {
    const cleanUrl = this.currentUrl().split(/[?#]/)[0] || '/';
    return cleanUrl === '/comparar';
  }

  toggleMobileMenu(event: Event): void {
    event.stopPropagation();
    if (this.mobileMenuOpen()) {
      this.closeMobileMenu(true);
      return;
    }
    this.shouldRestoreFocusOnClose = true;
    this.mobileMenuOpen.set(true);
    this.mobileOpenChange.emit(true);
  }

  closeMobileMenu(restoreFocus = false): void {
    if (!this.mobileMenuOpen()) return;
    this.shouldRestoreFocusOnClose = restoreFocus;
    this.mobileMenuOpen.set(false);
    this.mobileOpenChange.emit(false);
    const closedNative = closeModalDialog(this.mobileSheetRef()?.nativeElement);
    if (!closedNative && restoreFocus) {
      this.shouldRestoreFocusOnClose = false;
      this.focusRestoreRequest.update((count) => count + 1);
    }
  }

  navigateFromMobileSheet(event: MouseEvent, commands: string[]): void {
    // Allow modified clicks (new tab/window) to follow native link behavior.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    this.closeMobileMenu(false);

    if (this.pendingNavTimer !== null) {
      clearTimeout(this.pendingNavTimer);
      this.pendingNavTimer = null;
    }

    const reducedMotion =
      isPlatformBrowser(this.platformId) &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || !isPlatformBrowser(this.platformId)) {
      void this.navigateAndFocusMain(commands);
      return;
    }

    this.pendingNavTimer = setTimeout(() => {
      this.pendingNavTimer = null;
      void this.navigateAndFocusMain(commands);
    }, 180);
  }

  private async navigateAndFocusMain(commands: string[]): Promise<void> {
    const navigated = await this.router.navigate(commands);
    if (!navigated || !isPlatformBrowser(this.platformId)) {
      return;
    }

    const main = resolveFallbackLandmark(this.document);
    if (!main) {
      return;
    }

    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1');
    }
    main.focus({ preventScroll: true });
  }

  openComparator(event: MouseEvent): void {
    this.closeAllMenus();
    const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.favoritesService.requestComparatorOpen(trigger);
  }

  closeAllMenus(restoreFocus = false): void {
    this.closeMobileMenu(restoreFocus);
  }

  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.mobileMenuOpen()) {
      return;
    }

    if (event.key === 'Escape') {
      this.onEscapeKey();
      return;
    }

    if (event.key === 'Tab') {
      this.onMobileSheetKeydown(event);
    }
  }

  onEscapeKey(): void {
    this.closeMobileMenu(true);
  }

  onMobileSheetClose(): void {
    if (this.mobileMenuOpen()) {
      this.mobileMenuOpen.set(false);
      this.mobileOpenChange.emit(false);
    }
    if (this.shouldRestoreFocusOnClose) {
      this.shouldRestoreFocusOnClose = false;
      this.focusRestoreRequest.update((count) => count + 1);
    }
  }

  onBackdropClick(): void {
    this.closeMobileMenu(true);
  }

  onMobileSheetKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.mobileMenuOpen()) {
      return;
    }

    const sheetEl = this.mobileSheetRef()?.nativeElement;
    if (!sheetEl) {
      return;
    }

    const sheetFocusables = getDialogFocusableElements(sheetEl);
    const toggleBtn = this.menuToggleRef()?.nativeElement;
    const focusables =
      toggleBtn && toggleBtn.isConnected && !toggleBtn.disabled
        ? [toggleBtn, ...sheetFocusables]
        : sheetFocusables;

    if (focusables.length === 0) {
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = this.document.activeElement as HTMLElement | null;
    const currentIndex = active ? focusables.indexOf(active) : -1;

    if (event.shiftKey) {
      if (currentIndex <= 0) {
        event.preventDefault();
        last.focus();
      } else if (active === sheetFocusables[0] && toggleBtn) {
        event.preventDefault();
        toggleBtn.focus();
      }
    } else if (currentIndex === -1 || active === last) {
      event.preventDefault();
      first.focus();
    } else if (active === toggleBtn && sheetFocusables.length > 0) {
      event.preventDefault();
      sheetFocusables[0].focus();
    }
  }
}
