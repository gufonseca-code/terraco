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
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  FavoritesService,
  LancamentosService,
  LiveAnnouncerService,
  type Lancamento,
  type LancamentoSummary,
  UtmService,
  ViewportInsetsService,
  formatPriceOrConsult,
} from '../../core';
import {
  captureActiveElement,
  focusAdjacentOrFallback,
  getPageFocusFallback,
  isPointerOutsideElement,
  restoreFocus,
  supportsDialogClosedBy,
} from '../shared/dialog.utils';

@Component({
  selector: 'app-favorites-tray',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (savedLaunches().length > 0 && !isOpen()) {
      <aside
        #trayRef
        aria-label="Lançamentos salvos"
        animate.enter="terraco-toolbar-enter"
        animate.leave="terraco-toolbar-leave"
        [style.bottom]="'calc(1rem + var(--terraco-consent-banner-inset, 0px))'"
        class="fixed left-1/2 z-40 flex min-h-[56px] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2.5 rounded-pill border border-border-subtle bg-elevated/95 px-3.5 py-2 shadow-floating backdrop-blur-md sm:gap-3 sm:px-4"
      >
        <div class="flex items-center gap-2 pl-0.5 text-sm font-normal text-ink">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="currentColor"
            class="h-4 w-4 shrink-0 text-highlight-text"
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
          #trayTriggerRef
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

    <dialog
      #dialogRef
      closedby="any"
      aria-labelledby="favorites-dialog-title"
      (close)="onDialogClose()"
      (pointerdown)="onDialogPointerDown($event)"
      (pointerup)="onDialogPointerUp($event)"
      class="terraco-modal-dialog m-0 mt-auto max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-lg border border-border-subtle bg-elevated p-0 text-ink shadow-floating open:flex sm:m-auto sm:rounded-lg"
    >
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="favorites-dialog-status"
        class="sr-only"
      >
        {{ dialogStatusMessage() }}
      </div>
      @if (isOpen() && savedLaunches().length > 0) {
        <header
          class="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4 sm:px-6 sm:py-5"
        >
          <div class="min-w-0">
            <h2
              id="favorites-dialog-title"
              class="font-display text-xl leading-[1.2] font-medium tracking-[-0.02em] text-ink sm:text-2xl"
            >
              @if (savedCount() >= 2) {
                Comparar lançamentos
              } @else {
                Lançamento salvo
              }
            </h2>
            <p class="mt-1 text-sm font-normal text-ink-muted tabular-nums">
              @if (savedCount() === 1) {
                1 imóvel salvo para consulta rápida.
              } @else {
                {{ savedCount() }} imóveis salvos lado a lado.
              }
            </p>
          </div>

          <button
            #closeButton
            type="button"
            autofocus
            (click)="close()"
            aria-label="Fechar comparador"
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
        </header>

        <div
          tabindex="0"
          role="region"
          aria-label="Tabela comparativa de lançamentos"
          class="flex-1 overflow-auto focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-[-2px]"
        >
          <table class="w-full min-w-[560px] border-collapse text-left">
            <thead>
              <tr class="border-b border-border-subtle">
                <th
                  scope="col"
                  class="sticky left-0 z-10 w-36 bg-elevated px-4 py-4 align-bottom text-[13px] font-medium text-ink-muted sm:w-44 sm:px-6"
                >
                  Comparativo
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <th scope="col" class="min-w-[220px] px-4 py-4 align-top font-normal sm:px-5">
                    <div class="flex flex-col gap-3">
                      <a
                        [routerLink]="['/lancamentos', launch.slug]"
                        (click)="close()"
                        class="group block overflow-hidden rounded-sm border border-border-subtle bg-surface"
                      >
                        <img
                          [src]="launch.imagem"
                          [alt]="launch.imagemAlt || launch.nome"
                          [attr.width]="launch.imagemWidth"
                          [attr.height]="launch.imagemHeight"
                          loading="lazy"
                          decoding="async"
                          class="aspect-[16/10] w-full object-cover"
                        />
                      </a>

                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <a
                            [routerLink]="['/lancamentos', launch.slug]"
                            (click)="close()"
                            class="font-display block text-base leading-[1.25] font-medium tracking-[-0.01em] text-ink hover:text-brand"
                          >
                            {{ launch.nome }}
                          </a>
                          <p class="mt-0.5 text-[13px] font-normal text-ink-muted">
                            {{ launch.bairro }}
                          </p>
                        </div>

                        <button
                          #removeButton
                          type="button"
                          (click)="removeLaunch(launch.slug, $index)"
                          [attr.aria-label]="'Remover ' + launch.nome + ' dos salvos'"
                          class="terraco-btn inline-flex min-h-[36px] shrink-0 cursor-pointer items-center rounded-pill px-2.5 text-[13px] font-medium text-ink-muted hover:bg-surface hover:text-ink"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  </th>
                }
              </tr>
            </thead>

            <tbody class="divide-y divide-border-subtle text-[13px] leading-[1.5] text-ink">
              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6"
                >
                  Dormitórios
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <td class="px-4 py-3.5 align-top font-normal sm:px-5">
                    {{ formatValue(launch.quartos) }}
                  </td>
                }
              </tr>

              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6"
                >
                  Metragem
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <td class="px-4 py-3.5 align-top font-normal tabular-nums sm:px-5">
                    {{ formatValue(launch.metragem) }}
                  </td>
                }
              </tr>

              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6"
                >
                  Tipologias
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <td class="px-4 py-3.5 align-top font-normal sm:px-5">
                    {{ formatValue(launch.tipologias) }}
                  </td>
                }
              </tr>

              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6"
                >
                  Vagas
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <td class="px-4 py-3.5 align-top font-normal tabular-nums sm:px-5">
                    {{ formatValue(launch.vagas) }}
                  </td>
                }
              </tr>

              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6"
                >
                  Entrega
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <td class="px-4 py-3.5 align-top font-normal tabular-nums sm:px-5">
                    {{ formatValue(launch.entrega) }}
                  </td>
                }
              </tr>

              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6"
                >
                  A partir de
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <td class="px-4 py-3.5 align-top font-medium tabular-nums text-ink sm:px-5">
                    {{ formatPrice(launch.precoAPartirDe) }}
                  </td>
                }
              </tr>

              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6"
                >
                  Construtora
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  <td class="px-4 py-3.5 align-top font-normal sm:px-5">
                    {{ formatValue(launch.construtora) }}
                  </td>
                }
              </tr>

              @if (hasAnySpecialConditions()) {
                <tr>
                  <th
                    scope="row"
                    class="sticky left-0 z-10 bg-elevated px-4 py-4 align-top font-medium text-ink-muted sm:px-6"
                  >
                    Condições especiais
                  </th>
                  @for (launch of savedLaunches(); track launch.slug) {
                    @let condicoes = getCondicoesEspeciais(launch);
                    <td class="px-4 py-4 align-top font-normal sm:px-5">
                      @if (condicoes.length > 0) {
                        <ul class="space-y-1.5">
                          @for (cond of condicoes.slice(0, 2); track $index) {
                            <li class="flex items-start gap-2">
                              <span
                                aria-hidden="true"
                                class="mt-2 h-1.5 w-1.5 shrink-0 rounded-pill bg-accent"
                              ></span>
                              <span>{{ cond }}</span>
                            </li>
                          }
                        </ul>
                      } @else {
                        <span class="text-ink-muted">Sob consulta</span>
                      }
                    </td>
                  }
                </tr>
              }

              <tr>
                <th
                  scope="row"
                  class="sticky left-0 z-10 bg-elevated px-4 py-4 align-top font-medium text-ink-muted sm:px-6"
                >
                  Principais diferenciais
                </th>
                @for (launch of savedLaunches(); track launch.slug) {
                  @let diferenciais = getDiferenciais(launch);
                  <td class="px-4 py-4 align-top font-normal sm:px-5">
                    @if (diferenciais.length > 0) {
                      <ul class="space-y-1.5">
                        @for (item of diferenciais.slice(0, 3); track $index) {
                          <li class="flex items-start gap-2">
                            <span
                              aria-hidden="true"
                              class="mt-2 h-1.5 w-1.5 shrink-0 rounded-pill bg-brand"
                            ></span>
                            <span>{{ item }}</span>
                          </li>
                        }
                      </ul>
                    } @else {
                      <span class="text-ink-muted">Sob consulta</span>
                    }
                  </td>
                }
              </tr>
            </tbody>
          </table>
        </div>

        <footer
          class="flex flex-col items-stretch justify-between gap-3 border-t border-border-subtle bg-canvas px-5 py-4 sm:flex-row sm:items-center sm:px-6"
        >
          <p class="text-[13px] font-normal text-ink-muted">
            Sem compromisso. Enviamos plantas, tabela e condições direto no seu WhatsApp.
          </p>

          <a
            [href]="whatsappComparatorHref()"
            target="_blank"
            rel="noopener noreferrer"
            class="terraco-btn terraco-btn-moss inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-pill bg-brand px-5 text-[13px] font-medium text-ink-inverse hover:bg-brand-hover"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-4 w-4 shrink-0"
            >
              <path
                d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
              />
            </svg>
            Receber esse comparativo no meu WhatsApp
          </a>
        </footer>
      }
    </dialog>
  `,
})
export class FavoritesTrayComponent {
  private readonly favoritesService = inject(FavoritesService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewportInsets = inject(ViewportInsetsService);

  readonly dialogStatusMessage = signal('');

  readonly isOpen = linkedSignal<number, boolean>({
    source: () => this.savedLaunches().length,
    computation: (count, previous) => {
      if (count === 0) {
        return false;
      }
      return previous?.value ?? false;
    },
  });

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly trayRef = viewChild<ElementRef<HTMLElement>>('trayRef');
  private readonly trayTriggerRef = viewChild<ElementRef<HTMLButtonElement>>('trayTriggerRef');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly removeButtons = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');
  private stopObservingInset: (() => void) | null = null;
  private observedTrayElement: HTMLElement | null = null;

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

  readonly hasAnySpecialConditions = computed(() =>
    this.savedLaunches().some((launch) => this.getCondicoesEspeciais(launch).length > 0),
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

  private pressedOutsideDialog = false;
  private dialogOpener: HTMLElement | null = null;
  private wasDialogOpen = false;
  private pendingRemovalIndex: number | null = null;
  private pendingClearFocus = false;

  constructor() {
    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        const savedCount = this.savedLaunches().length;
        const shouldOpen = this.isOpen() && savedCount > 0;
        const trayTrigger = this.trayTriggerRef()?.nativeElement ?? null;
        const closeButton = this.closeButtonRef()?.nativeElement ?? null;
        const removeButtons = this.removeButtons().map((ref) => ref.nativeElement);

        if (shouldOpen) {
          if (dialog && !dialog.open) {
            dialog.showModal();
          }
          this.wasDialogOpen = true;

          if (this.pendingRemovalIndex !== null) {
            const removedIndex = this.pendingRemovalIndex;
            this.pendingRemovalIndex = null;
            focusAdjacentOrFallback(
              removeButtons,
              removedIndex,
              closeButton ?? getPageFocusFallback(),
            );
          }
          return;
        }

        if (dialog && dialog.open) {
          dialog.close();
        }

        if (this.wasDialogOpen) {
          this.wasDialogOpen = false;
          this.pendingRemovalIndex = null;
          this.pendingClearFocus = false;
          const opener = this.dialogOpener;
          this.dialogOpener = null;

          if (savedCount > 0) {
            restoreFocus(opener, trayTrigger ?? getPageFocusFallback());
          } else {
            restoreFocus(null, getPageFocusFallback());
          }
        } else if (this.pendingClearFocus) {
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
      this.dialogStatusMessage.set('');
      if (isPlatformBrowser(this.platformId)) {
        this.dialogOpener = captureActiveElement();
      }
      this.isOpen.set(true);
      for (const launch of launches) {
        void this.lancamentosService.loadBySlug(launch.slug);
      }
    }
  }

  close(): void {
    this.dialogStatusMessage.set('');
    this.isOpen.set(false);
  }

  removeLaunch(slug: string, index?: number): void {
    const launchName =
      this.savedLaunches().find((launch) => launch.slug === slug)?.nome ?? 'Lançamento';
    const resolvedIndex = index ?? this.savedLaunches().findIndex((launch) => launch.slug === slug);
    this.pendingRemovalIndex = resolvedIndex >= 0 ? resolvedIndex : 0;
    this.favoritesService.toggle(slug);

    const remaining = this.savedLaunches().length;
    if (remaining > 0) {
      const countLabel = remaining === 1 ? '1 lançamento salvo' : `${remaining} lançamentos salvos`;
      this.dialogStatusMessage.set(`${launchName} removido dos salvos. ${countLabel}.`);
      return;
    }

    const dialog = this.dialogRef()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    }
    this.dialogStatusMessage.set('');
    this.liveAnnouncer.announce(`${launchName} removido dos salvos. Nenhum lançamento salvo.`);
  }

  clearAll(): void {
    this.pendingClearFocus = true;
    this.favoritesService.clear();
    const dialog = this.dialogRef()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    }
    this.dialogStatusMessage.set('');
    this.isOpen.set(false);
    this.liveAnnouncer.announce('Todos os lançamentos salvos foram removidos.');
  }

  onDialogClose(): void {
    this.dialogStatusMessage.set('');
    if (this.isOpen()) {
      this.isOpen.set(false);
    }
  }

  onDialogPointerDown(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    this.pressedOutsideDialog = !!dialog && isPointerOutsideElement(event, dialog);
  }

  onDialogPointerUp(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    if (this.pressedOutsideDialog && dialog && isPointerOutsideElement(event, dialog)) {
      this.close();
    }
    this.pressedOutsideDialog = false;
  }

  getCondicoesEspeciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return 'condicoesEspeciais' in launch && Array.isArray(launch.condicoesEspeciais)
      ? launch.condicoesEspeciais
      : [];
  }

  getDiferenciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return 'diferenciais' in launch && Array.isArray(launch.diferenciais)
      ? launch.diferenciais
      : [];
  }

  formatValue(value: string | undefined): string {
    const trimmed = value?.trim();
    return trimmed ? trimmed : 'Sob consulta';
  }

  formatPrice(value: number | undefined): string {
    return formatPriceOrConsult(value);
  }
}
