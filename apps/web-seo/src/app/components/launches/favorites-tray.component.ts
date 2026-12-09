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
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  FavoritesService,
  LancamentosService,
  type Lancamento,
  type LancamentoSummary,
  UtmService,
  ViewportInsetsService,
} from '../../core';
import { captureActiveElement, getPageFocusFallback, restoreFocus } from '../shared/dialog.utils';
import { FavoritesComparisonDialogComponent } from './favorites-comparison-dialog.component';

@Component({
  selector: 'app-favorites-tray',
  imports: [FavoritesComparisonDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './favorites-tray.component.html',
})
export class FavoritesTrayComponent {
  private readonly favoritesService = inject(FavoritesService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly utmService = inject(UtmService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewportInsets = inject(ViewportInsetsService);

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
      const isTrayVisible = this.savedLaunches().length > 0 && !this.isOpen();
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

  private clearInsetObservation(): void {
    this.stopObservingInset?.();
    this.stopObservingInset = null;
    this.observedTrayElement = null;
  }

  open(): void {
    const launches = this.savedLaunches();
    if (launches.length > 0) {
      if (isPlatformBrowser(this.platformId)) {
        this.dialogOpener.set(captureActiveElement());
      }
      this.isOpen.set(true);
      for (const launch of launches) {
        void this.lancamentosService.loadBySlug(launch.slug);
      }
    }
  }

  close(): void {
    this.isOpen.set(false);
  }

  removeLaunch(slug: string): void {
    this.favoritesService.toggle(slug);
  }

  clearAll(): void {
    this.pendingClearFocus = true;
    const slugs = this.savedLaunches().map((launch) => launch.slug);
    for (const slug of slugs) {
      this.favoritesService.toggle(slug);
    }
    this.isOpen.set(false);
  }
}
