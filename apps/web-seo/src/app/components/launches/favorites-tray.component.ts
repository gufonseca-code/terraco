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
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  FavoritesService,
  LancamentosService,
  LiveAnnouncerService,
  type Lancamento,
  type LancamentoSummary,
  UtmService,
  ViewportInsetsService,
} from '../../core';
import { captureActiveElement, getPageFocusFallback, restoreFocus } from '../shared/dialog.utils';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { FavoritesComparisonDialogComponent } from './favorites-comparison-dialog.component';

const MOBILE_VIEWPORT_QUERY = '(max-width: 639.98px)';

@Component({
  selector: 'app-favorites-tray',
  imports: [FavoritesComparisonDialogComponent, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './favorites-tray.component.html',
})
export class FavoritesTrayComponent {
  private readonly favoritesService = inject(FavoritesService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewportInsets = inject(ViewportInsetsService);

  readonly dialogStatusMessage = signal('');
  readonly hydratingSlugs = signal<ReadonlySet<string>>(new Set());
  readonly isMobileViewport = signal(false);

  readonly isOpen = linkedSignal<number, boolean>({
    source: () => this.savedLaunches().length,
    computation: (count, previous) => {
      if (count === 0) {
        return false;
      }
      return previous?.value ?? false;
    },
  });

  readonly dialogOpener = signal<HTMLElement | null>(null);

  private readonly trayRef = viewChild<ElementRef<HTMLElement>>('trayRef');
  private readonly trayTriggerRef = viewChild<ElementRef<HTMLButtonElement>>('trayTriggerRef');
  readonly trayTriggerElement = computed<HTMLElement | null>(
    () => this.trayTriggerRef()?.nativeElement ?? null,
  );

  private stopObservingInset: (() => void) | null = null;
  private observedTrayElement: HTMLElement | null = null;
  private pendingClearFocus = false;
  private hydrationRunId = 0;

  readonly savedLaunches = computed<readonly (Lancamento | LancamentoSummary)[]>(() => {
    const favorites = this.favoritesService.favorites();
    if (favorites.length === 0) {
      return [];
    }

    const bySlug = new Map(
      this.lancamentosService.lancamentos().map((launch) => [launch.slug, launch]),
    );

    const matched: (Lancamento | LancamentoSummary)[] = [];
    for (const slug of favorites) {
      const launch = this.lancamentosService.getBySlug(slug) ?? bySlug.get(slug);
      if (launch) {
        matched.push(launch);
      }
    }
    return matched;
  });

  readonly savedCount = computed(() => this.savedLaunches().length);

  readonly isTrayDeferredByConsent = computed(
    () => this.isMobileViewport() && this.viewportInsets.consentBannerInset() > 0,
  );

  readonly showFloatingTray = computed(
    () => this.savedLaunches().length > 0 && !this.isOpen() && !this.isTrayDeferredByConsent(),
  );

  readonly whatsappComparatorHref = computed(() => {
    const launches = this.savedLaunches();
    if (launches.length === 0) {
      return this.utmService.buildWhatsAppUrl(
        'Oi! Gostaria de receber informações sobre os lançamentos da Terraço.',
      );
    }

    const formattedItems = launches.map((launch) => `${launch.nome} (${launch.bairro})`);

    if (formattedItems.length === 1) {
      return this.utmService.buildWhatsAppUrl(
        `Oi! Salvei o lançamento ${formattedItems[0]} na Terraço e gostaria de receber o comparativo com plantas e condições no meu WhatsApp.`,
      );
    }

    const lastItem = formattedItems[formattedItems.length - 1];
    const headItems = formattedItems.slice(0, -1).join(', ');

    return this.utmService.buildWhatsAppUrl(
      `Oi! Salvei estes lançamentos na Terraço para comparar: ${headItems} e ${lastItem}. Pode me enviar esse comparativo no meu WhatsApp?`,
    );
  });

  constructor() {
    this.setupMobileViewportListener();

    afterRenderEffect({
      write: () => {
        const savedCount = this.savedLaunches().length;
        if (this.pendingClearFocus && savedCount === 0 && !this.isOpen()) {
          this.pendingClearFocus = false;
          restoreFocus(null, getPageFocusFallback());
        }
      },
    });

    afterRenderEffect(() => {
      const isTrayVisible = this.showFloatingTray();
      const trayEl = this.trayRef()?.nativeElement ?? null;

      if (isTrayVisible && trayEl && isPlatformBrowser(this.platformId)) {
        if (this.observedTrayElement !== trayEl) {
          this.stopObservingInset?.();
          this.observedTrayElement = trayEl;
          this.stopObservingInset = this.viewportInsets.observeElement(
            'favorites-tray',
            'bottom',
            trayEl,
            {
              fallbackHeightPx: 56,
              extraMarginPx: 16,
            },
          );
        }
      } else {
        this.clearInsetObservation();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearInsetObservation();
    });
  }

  private setupMobileViewportListener(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    if (typeof win.matchMedia === 'function') {
      const mediaQuery = win.matchMedia(MOBILE_VIEWPORT_QUERY);
      this.isMobileViewport.set(mediaQuery.matches);
      const onChange = (event: MediaQueryListEvent): void => {
        this.isMobileViewport.set(event.matches);
      };
      mediaQuery.addEventListener?.('change', onChange);
      this.destroyRef.onDestroy(() => {
        mediaQuery.removeEventListener?.('change', onChange);
      });
      return;
    }

    this.isMobileViewport.set(win.innerWidth > 0 && win.innerWidth < 640);
  }

  private clearInsetObservation(): void {
    this.stopObservingInset?.();
    this.stopObservingInset = null;
    this.observedTrayElement = null;
  }

  open(): void {
    const launches = this.savedLaunches();
    if (launches.length === 0) {
      return;
    }

    this.dialogStatusMessage.set('');
    if (isPlatformBrowser(this.platformId)) {
      this.dialogOpener.set(captureActiveElement());
    }

    const slugs = launches.map((launch) => launch.slug);
    const missingSlugs = slugs.filter((slug) => !this.lancamentosService.getBySlug(slug));
    const runId = ++this.hydrationRunId;

    if (missingSlugs.length > 0) {
      this.hydratingSlugs.update((current) => {
        const next = new Set(current);
        for (const slug of missingSlugs) {
          next.add(slug);
        }
        return next;
      });
    }

    this.isOpen.set(true);

    void this.lancamentosService
      .loadBySlugs(slugs)
      .catch(() => undefined)
      .finally(() => {
        if (missingSlugs.length === 0) {
          return;
        }
        if (this.hydrationRunId === runId) {
          this.hydratingSlugs.set(new Set());
          return;
        }
        this.hydratingSlugs.update((current) => {
          const next = new Set(current);
          for (const slug of missingSlugs) {
            if (this.lancamentosService.getBySlug(slug)) {
              next.delete(slug);
            }
          }
          return next;
        });
      });
  }

  close(): void {
    this.dialogStatusMessage.set('');
    this.isOpen.set(false);
  }

  removeLaunch(slug: string): void {
    const launchName =
      this.savedLaunches().find((launch) => launch.slug === slug)?.nome ?? 'Lançamento';
    this.favoritesService.toggle(slug);

    const remaining = this.savedLaunches().length;
    if (remaining > 0) {
      const countLabel = remaining === 1 ? '1 lançamento salvo' : `${remaining} lançamentos salvos`;
      this.dialogStatusMessage.set(`${launchName} removido dos salvos. ${countLabel}.`);
      return;
    }

    this.dialogStatusMessage.set('');
    this.liveAnnouncer.announce(`${launchName} removido dos salvos. Nenhum lançamento salvo.`);
  }

  clearAll(): void {
    this.pendingClearFocus = true;
    this.favoritesService.clear();
    this.dialogStatusMessage.set('');
    this.isOpen.set(false);
    this.liveAnnouncer.announce('Todos os lançamentos salvos foram removidos.');
  }
}
