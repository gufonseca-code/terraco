import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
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
import { FavoritesService, SITE_CONTACT_CHANNELS, UtmService, isCompararRoute } from '../../core';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import { getFocusableElements, restoreFocus, trapFocusOnTab } from '../shared/dialog.utils';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { TerracoStairsMarkComponent } from './terraco-logo.component';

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
    TerracoStairsMarkComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onDocumentEscape()',
  },
  templateUrl: './navbar-links.component.html',
})
export class NavbarLinksComponent {
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly favoritesService = inject(FavoritesService);
  private readonly utmService = inject(UtmService);
  private readonly currentUrl = signal<string>(this.router.url);
  private readonly mobileSheetRef = viewChild<ElementRef<HTMLDialogElement>>('mobileSheetRef');
  private readonly menuToggleRef = viewChild<ElementRef<HTMLButtonElement>>('menuToggleRef');

  private wasMobileMenuOpen = false;
  private shouldRestoreFocusOnClose = false;

  readonly primaryItems = PRIMARY_NAV_ITEMS;
  readonly mobileMenuOpen = signal<boolean>(false);
  readonly mobileOpenChange = output<boolean>();

  readonly isCompararRoute = computed(() => isCompararRoute(this.router, this.currentUrl()));

  readonly favoritesCount = computed(() => this.favoritesService.resolvedFavorites().length);

  readonly showFavoritesTrigger = computed(
    () => this.favoritesCount() > 0 && !this.isCompararRoute(),
  );

  readonly favoritesButtonLabel = computed(() =>
    this.favoritesCount() === 1 ? 'Ver salvo' : 'Comparar',
  );

  readonly favoritesAriaLabel = computed(() => {
    const count = this.favoritesCount();
    return count === 1 ? 'Ver 1 lançamento salvo' : `Comparar ${count} lançamentos salvos`;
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
        }
      },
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
    if (this.isCompararRoute() || this.favoritesCount() === 0) {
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
