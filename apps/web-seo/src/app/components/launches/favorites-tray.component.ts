import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { FavoritesService, LancamentosService, type Lancamento, UtmService } from '../../core';
import { FavoritesComparisonDialogComponent } from './favorites-comparison-dialog.component';

@Component({
  selector: 'app-favorites-tray',
  imports: [FavoritesComparisonDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (savedLaunches().length > 0 && !isOpen()) {
      <aside
        aria-label="Lançamentos salvos"
        animate.enter="terraco-toolbar-enter"
        animate.leave="terraco-toolbar-leave"
        class="fixed bottom-4 left-1/2 z-40 flex min-h-[56px] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2.5 rounded-pill border border-border-subtle bg-elevated/95 px-3.5 py-2 shadow-floating backdrop-blur-md sm:gap-3 sm:px-4"
      >
        <div class="flex items-center gap-2 pl-0.5 text-sm font-normal text-ink">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="currentColor"
            class="h-4 w-4 shrink-0 text-highlight"
          >
            <path
              d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
            />
          </svg>
          <span class="whitespace-nowrap tabular-nums">
            @if (savedCount() === 1) {
              1 lançamento salvo
            } @else {
              {{ savedCount() }} lançamentos salvos
            }
          </span>
        </div>

        <button
          #openButton
          type="button"
          (click)="open()"
          class="terraco-btn terraco-btn-moss inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center rounded-pill bg-brand px-4 text-[13px] font-medium whitespace-nowrap text-ink-inverse hover:bg-brand-hover"
        >
          {{ savedCount() >= 2 ? 'Comparar' : 'Ver salvo' }}
        </button>

        <button
          type="button"
          (click)="clearAll()"
          aria-label="Limpar lançamentos salvos"
          class="terraco-btn inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center rounded-pill px-2.5 text-[13px] font-medium whitespace-nowrap text-ink-muted hover:bg-surface hover:text-ink"
        >
          Limpar
        </button>
      </aside>
    }

    <app-favorites-comparison-dialog
      [isOpen]="isOpen()"
      [savedLaunches]="savedLaunches()"
      [whatsappComparatorHref]="whatsappComparatorHref()"
      [statusMessage]="dialogStatusMessage()"
      [openerElement]="openerElement()"
      [fallbackFocusTarget]="openButtonElement()"
      (closed)="close()"
      (removeRequested)="removeLaunch($event.slug)"
    />
  `,
})
export class FavoritesTrayComponent {
  private readonly document = inject(DOCUMENT);
  private readonly favoritesService = inject(FavoritesService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly utmService = inject(UtmService);

  private readonly openButtonRef = viewChild<ElementRef<HTMLButtonElement>>('openButton');

  readonly isOpen = linkedSignal<number, boolean>({
    source: () => this.savedLaunches().length,
    computation: (count, previous) => {
      if (count === 0) {
        return false;
      }
      return previous?.value ?? false;
    },
  });

  readonly openerElement = signal<HTMLElement | null>(null);
  readonly dialogStatusMessage = signal('');
  readonly openButtonElement = computed(() => this.openButtonRef()?.nativeElement ?? null);

  readonly savedLaunches = computed<Lancamento[]>(() => {
    const favorites = this.favoritesService.favorites();
    if (favorites.length === 0) {
      return [];
    }

    const bySlug = new Map(
      this.lancamentosService.lancamentos().map((launch) => [launch.slug, launch]),
    );

    const matched: Lancamento[] = [];
    for (const slug of favorites) {
      const launch = bySlug.get(slug);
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

  open(): void {
    if (this.savedLaunches().length > 0) {
      const active = this.document.activeElement;
      this.openerElement.set(active instanceof HTMLElement ? active : this.openButtonElement());
      this.dialogStatusMessage.set('');
      this.isOpen.set(true);
    }
  }

  close(): void {
    this.isOpen.set(false);
  }

  removeLaunch(slug: string): void {
    const removed = this.savedLaunches().find((launch) => launch.slug === slug);
    this.favoritesService.toggle(slug);
    if (removed) {
      this.dialogStatusMessage.set(`${removed.nome} removido dos lançamentos salvos.`);
    }
  }

  clearAll(): void {
    const slugs = this.savedLaunches().map((launch) => launch.slug);
    for (const slug of slugs) {
      this.favoritesService.toggle(slug);
    }
    this.isOpen.set(false);
  }
}
