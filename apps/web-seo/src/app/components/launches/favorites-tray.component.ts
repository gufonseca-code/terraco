import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs/operators';
import {
  ConsentService,
  FavoritesService,
  LancamentosService,
  type LancamentoListSummary,
  SITE_NAME,
  UtmService,
  buildComparisonShareUrl,
  formatPriceOrConsult,
} from '../../core';
import { ShareButtonComponent } from './share-button.component';
import {
  closeModalDialog,
  createDialogBackdropDismissHandlers,
  handoffFocusAfterItemRemoval,
  openModalDialog,
  resolveFallbackLandmark,
  restoreDialogFocus,
} from '../shared/dialog.utils';

type UndoFocusTarget = 'undo' | 'openTrigger' | 'fallback';

@Component({
  selector: 'app-favorites-tray',
  imports: [RouterLink, ShareButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown.escape)': 'onTrayEscape($event)',
  },
  template: `
    @if (!isOnCompararRoute() && (hasFavorites() || isUndoVisible())) {
      <aside
        [attr.aria-label]="
          isUndoVisible() ? 'Desfazer limpeza de lançamentos salvos' : 'Lançamentos salvos'
        "
        [attr.inert]="isOpen() ? '' : null"
        [attr.aria-hidden]="isOpen() ? 'true' : null"
        [attr.aria-busy]="!isUndoVisible() && isHydrating() ? 'true' : null"
        [attr.data-consent-offset]="isConsentBannerOpen() ? 'true' : null"
        animate.enter="terraco-toolbar-enter"
        animate.leave="terraco-toolbar-leave"
        class="terraco-reflow-bar fixed left-1/2 z-40 min-h-[56px] w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 justify-center gap-2.5 rounded-2xl border border-border-subtle bg-elevated/95 px-3.5 py-2 shadow-floating backdrop-blur-md transition-[bottom,opacity] duration-200 motion-reduce:transition-none sm:justify-between sm:gap-3 sm:rounded-pill sm:px-4"
        [class]="trayPositionClasses()"
        [class.invisible]="isOpen()"
        [class.opacity-0]="isOpen()"
        [class.pointer-events-none]="isOpen()"
      >
        @if (isUndoVisible()) {
          <div
            data-testid="favorites-undo-status"
            role="status"
            aria-live="polite"
            class="flex min-w-0 items-center gap-2 pl-0.5 text-sm font-normal text-ink"
          >
            <span class="terraco-wrap-text">Lista limpa</span>
          </div>

          <div class="flex flex-wrap items-center justify-center gap-2">
            <button
              #undoButton
              type="button"
              (click)="undoClear()"
              class="terraco-btn terraco-btn-moss inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-pill bg-brand px-4 text-[13px] font-medium whitespace-nowrap text-ink-inverse hover:bg-brand-hover"
            >
              Desfazer
            </button>

            <button
              type="button"
              (click)="dismissUndo()"
              aria-label="Fechar aviso de lista limpa"
              class="terraco-btn inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-pill px-3 text-[13px] font-medium text-ink-muted hover:bg-surface hover:text-ink"
            >
              Fechar
            </button>
          </div>
        } @else {
          <div class="flex min-w-0 items-center gap-2 pl-0.5 text-sm font-normal text-ink">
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
            <span class="terraco-wrap-text tabular-nums">
              @if (savedCount() === 1) {
                1 lançamento salvo
              } @else {
                {{ savedCount() }} lançamentos salvos
              }
            </span>
            @if (isHydrating()) {
              <span
                data-testid="favorites-tray-loading"
                role="status"
                aria-live="polite"
                class="inline-flex items-center"
              >
                <span
                  aria-hidden="true"
                  class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border-strong border-t-brand motion-reduce:animate-none"
                ></span>
                <span class="sr-only">Carregando lançamentos salvos</span>
              </span>
            }
          </div>

          <div class="flex flex-wrap items-center justify-center gap-2">
            <button
              #openTrigger
              type="button"
              (click)="open()"
              class="terraco-btn terraco-btn-moss inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-pill bg-brand px-4 text-[13px] font-medium text-ink-inverse hover:bg-brand-hover"
            >
              {{ savedCount() >= 2 ? 'Comparar' : 'Ver salvo' }}
            </button>

            <button
              type="button"
              (click)="clearAll()"
              aria-label="Limpar lançamentos salvos"
              class="terraco-btn inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-pill px-3 text-[13px] font-medium text-ink-muted hover:bg-surface hover:text-ink"
            >
              Limpar
            </button>
          </div>
        }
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
      @if (isOpen() && hasFavorites()) {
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
              @if (isHydrating() && savedLaunches().length === 0) {
                Carregando imóveis salvos…
              } @else if (savedLaunches().length === 1) {
                1 imóvel salvo para consulta rápida.
              } @else if (savedLaunches().length > 1) {
                {{ savedLaunches().length }} imóveis salvos lado a lado.
              } @else {
                Nenhum dos imóveis salvos está disponível no momento.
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

        @if (savedLaunches().length > 0) {
          <div
            data-testid="favorites-tray-actions"
            class="flex flex-wrap items-center justify-between gap-2.5 border-b border-border-subtle bg-canvas/60 px-5 py-3 sm:px-6"
          >
            <app-share-button
              data-testid="favorites-tray-share"
              variant="pill"
              label="Compartilhar comparativo"
              [ariaLabel]="'Compartilhar link deste comparativo'"
              [title]="shareTitle()"
              [url]="comparisonShareUrl()"
              [text]="shareText()"
            />

            <a
              routerLink="/comparar"
              [queryParams]="{ imoveis: savedSlugsParam() }"
              (click)="close(false)"
              data-testid="favorites-tray-open-full"
              class="terraco-btn inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-pill border border-border-subtle bg-elevated px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface"
            >
              <span>Abrir página completa</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="h-3.5 w-3.5 shrink-0"
              >
                <path d="M7 17 17 7" />
                <path d="M7 7h10v10" />
              </svg>
            </a>
          </div>
        }

        @if (!isHydrating() && unresolvedSlugs().length > 0 && savedLaunches().length > 0) {
          <div
            data-testid="unresolved-favorites-notice"
            class="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface/60 px-5 py-3 text-[13px] text-ink-muted sm:px-6"
          >
            <span>
              @if (unresolvedSlugs().length === 1) {
                1 lançamento salvo não está mais disponível no catálogo.
              } @else {
                {{ unresolvedSlugs().length }} lançamentos salvos não estão mais disponíveis no
                catálogo.
              }
            </span>
            <button
              type="button"
              (click)="removeUnresolvedSlugs()"
              class="terraco-btn inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-pill border border-border-subtle bg-elevated px-3.5 text-[12px] font-medium text-ink hover:bg-canvas"
            >
              Remover indisponíveis
            </button>
          </div>
        }

        <div
          class="relative flex min-h-0 flex-1 flex-col"
          [class.overflow-hidden]="isMobileViewport() && savedLaunches().length > 0"
          [class.overflow-auto]="!isMobileViewport() || savedLaunches().length === 0"
        >
          @if (savedLaunches().length > 0) {
            @if (isMobileViewport()) {
              @if (hasExtraMobileLaunches()) {
                <div
                  data-testid="mobile-scroll-cue"
                  class="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-canvas/85 px-4 py-2 text-[12px] font-medium text-ink-muted"
                >
                  <span class="inline-flex items-center gap-1.5">
                    <span>Deslize para comparar mais</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      class="h-3.5 w-3.5 shrink-0"
                    >
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </span>
                  <span data-testid="mobile-scroll-count" class="shrink-0 tabular-nums">
                    {{ mobileVisibleRangeLabel() }}
                  </span>
                </div>
              }

              <div class="relative flex min-h-0 flex-1 overflow-hidden">
                <div
                  #mobileScrollContainer
                  data-testid="mobile-comparator"
                  (scroll)="onMobileComparatorScroll()"
                  class="min-h-0 flex-1 snap-x snap-mandatory overflow-auto bg-elevated"
                >
                  <div data-testid="mobile-comparator-track" [style.width]="mobileTrackWidth()">
                    <div
                      data-testid="mobile-pinned-cards"
                      class="sticky top-0 z-20 grid divide-x divide-border-subtle border-b border-border-subtle bg-elevated/95 backdrop-blur-sm"
                      [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                    >
                      @for (launch of savedLaunches(); track launch.slug) {
                        <article
                          data-testid="mobile-launch-card"
                          class="flex snap-start flex-col px-3.5 py-3.5"
                        >
                          <a
                            [routerLink]="['/lancamentos', launch.slug]"
                            (click)="close(false)"
                            class="group block overflow-hidden rounded-[12px] border border-border-subtle bg-surface"
                          >
                            <img
                              [src]="launch.imagem"
                              [alt]="launch.imagemAlt || launch.nome"
                              [attr.width]="launch.imagemWidth"
                              [attr.height]="launch.imagemHeight"
                              loading="lazy"
                              decoding="async"
                              class="h-24 w-full object-cover"
                            />
                          </a>

                          <div class="mt-2.5 min-w-0">
                            <a
                              [routerLink]="['/lancamentos', launch.slug]"
                              (click)="close(false)"
                              class="font-display block text-[15px] leading-[1.2] font-semibold tracking-[-0.01em] text-ink hover:text-brand"
                            >
                              {{ launch.nome }}
                            </a>
                            <p class="mt-0.5 text-[12px] font-normal text-ink-muted">
                              {{ launch.bairro }}
                            </p>
                          </div>

                          <div class="mt-auto pt-2.5">
                            <button
                              #removeLaunchButton
                              type="button"
                              (click)="removeLaunch(launch.slug)"
                              [attr.aria-label]="'Remover ' + launch.nome + ' dos salvos'"
                              class="terraco-btn inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-pill border border-border-subtle bg-surface px-3 text-[13px] font-medium text-ink-muted hover:bg-canvas hover:text-ink"
                            >
                              Remover
                            </button>
                          </div>
                        </article>
                      }
                    </div>

                    <div class="divide-y divide-border-subtle">
                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Dormitórios
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink">
                              {{ formatValue(launch.quartos) }}
                            </div>
                          }
                        </div>
                      </section>

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Metragem
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div
                              class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink tabular-nums"
                            >
                              {{ formatValue(launch.metragem) }}
                            </div>
                          }
                        </div>
                      </section>

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Tipologias
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink">
                              {{ formatValue(launch.tipologias) }}
                            </div>
                          }
                        </div>
                      </section>

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Vagas
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div
                              class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink tabular-nums"
                            >
                              {{ formatValue(launch.vagas) }}
                            </div>
                          }
                        </div>
                      </section>

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Entrega
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div
                              class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink tabular-nums"
                            >
                              {{ formatValue(launch.entrega) }}
                            </div>
                          }
                        </div>
                      </section>

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            A partir de
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div
                              class="px-3.5 py-3 text-[14px] leading-[1.4] font-semibold text-ink tabular-nums"
                            >
                              {{ formatPrice(launch.precoAPartirDe) }}
                            </div>
                          }
                        </div>
                      </section>

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Entrada mínima
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div
                              class="px-3.5 py-3 text-[13px] leading-[1.45] tabular-nums"
                              [class.text-ink]="launch.entradaMinima && launch.entradaMinima > 0"
                              [class.text-ink-muted]="
                                !launch.entradaMinima || launch.entradaMinima <= 0
                              "
                            >
                              {{ formatPrice(launch.entradaMinima) }}
                            </div>
                          }
                        </div>
                      </section>

                      @if (hasAnyPricePerSqm()) {
                        <section data-testid="mobile-spec-group">
                          <div class="border-b border-border-subtle/70 bg-canvas">
                            <h3
                              class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                            >
                              Preço/m²
                            </h3>
                          </div>
                          <div
                            class="grid divide-x divide-border-subtle/70"
                            [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                          >
                            @for (launch of savedLaunches(); track launch.slug) {
                              <div
                                class="px-3.5 py-3 text-[13px] leading-[1.45] tabular-nums"
                                [class.text-ink]="!!launch.precoMetroQuadrado?.trim()"
                                [class.text-ink-muted]="!launch.precoMetroQuadrado?.trim()"
                              >
                                {{ formatValue(launch.precoMetroQuadrado) }}
                              </div>
                            }
                          </div>
                        </section>
                      }

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Construtora
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink">
                              {{ formatValue(launch.construtora) }}
                            </div>
                          }
                        </div>
                      </section>

                      @if (hasAnySpecialConditions()) {
                        <section data-testid="mobile-spec-group">
                          <div class="border-b border-border-subtle/70 bg-canvas">
                            <h3
                              class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                            >
                              Condições especiais
                            </h3>
                          </div>
                          <div
                            class="grid divide-x divide-border-subtle/70"
                            [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                          >
                            @for (launch of savedLaunches(); track launch.slug) {
                              <div class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink">
                                @if (launch.condicoesEspeciais?.length) {
                                  <ul class="space-y-1.5">
                                    @for (
                                      cond of (launch.condicoesEspeciais ?? []).slice(0, 2);
                                      track $index
                                    ) {
                                      <li class="flex items-start gap-2">
                                        <span
                                          aria-hidden="true"
                                          class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-pill bg-accent"
                                        ></span>
                                        <span>{{ cond }}</span>
                                      </li>
                                    }
                                  </ul>
                                } @else {
                                  <span class="text-ink-muted">Sob consulta</span>
                                }
                              </div>
                            }
                          </div>
                        </section>
                      }

                      <section data-testid="mobile-spec-group">
                        <div class="border-b border-border-subtle/70 bg-canvas">
                          <h3
                            class="sticky left-0 inline-block px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase"
                          >
                            Principais diferenciais
                          </h3>
                        </div>
                        <div
                          class="grid divide-x divide-border-subtle/70"
                          [style.gridTemplateColumns]="mobileGridTemplateColumns()"
                        >
                          @for (launch of savedLaunches(); track launch.slug) {
                            <div class="px-3.5 py-3 text-[13px] leading-[1.45] text-ink">
                              @if (launch.diferenciais.length > 0) {
                                <ul class="space-y-1.5">
                                  @for (item of launch.diferenciais.slice(0, 3); track $index) {
                                    <li class="flex items-start gap-2">
                                      <span
                                        aria-hidden="true"
                                        class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-pill bg-brand"
                                      ></span>
                                      <span>{{ item }}</span>
                                    </li>
                                  }
                                </ul>
                              } @else {
                                <span class="text-ink-muted">Sob consulta</span>
                              }
                            </div>
                          }
                        </div>
                      </section>
                    </div>
                  </div>
                </div>

                @if (canScrollMobileRight()) {
                  <div
                    aria-hidden="true"
                    data-testid="mobile-scroll-fade"
                    class="pointer-events-none absolute inset-y-0 right-0 z-30 w-8 bg-gradient-to-l from-elevated via-elevated/75 to-transparent"
                  ></div>
                }
              </div>
            } @else {
              <table class="w-full min-w-[560px] border-collapse text-left">
                <thead>
                  <tr class="border-b border-border-subtle">
                    <th
                      scope="col"
                      class="sticky left-0 z-10 w-36 border-r border-border-subtle bg-elevated px-4 py-4 align-bottom text-[13px] font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:w-44 sm:px-6"
                    >
                      Comparativo
                    </th>
                    @for (launch of savedLaunches(); track launch.slug) {
                      <th scope="col" class="min-w-[220px] px-4 py-4 align-top font-normal sm:px-5">
                        <div class="flex flex-col gap-3">
                          <a
                            [routerLink]="['/lancamentos', launch.slug]"
                            (click)="close(false)"
                            class="group block overflow-hidden rounded-sm border border-border-subtle bg-surface"
                          >
                            <img
                              [src]="launch.imagem"
                              [alt]="launch.imagemAlt || launch.nome"
                              [attr.width]="launch.imagemWidth"
                              [attr.height]="launch.imagemHeight"
                              loading="lazy"
                              decoding="async"
                              class="aspect-[16/10] max-h-[148px] w-full object-cover"
                            />
                          </a>

                          <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                              <a
                                [routerLink]="['/lancamentos', launch.slug]"
                                (click)="close(false)"
                                class="font-display block text-base leading-[1.25] font-medium tracking-[-0.01em] text-ink hover:text-brand"
                              >
                                {{ launch.nome }}
                              </a>
                              <p class="mt-0.5 text-[13px] font-normal text-ink-muted">
                                {{ launch.bairro }}
                              </p>
                            </div>

                            <button
                              #removeLaunchButton
                              type="button"
                              (click)="removeLaunch(launch.slug)"
                              [attr.aria-label]="'Remover ' + launch.nome + ' dos salvos'"
                              class="terraco-btn inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-pill px-3 text-[13px] font-medium text-ink-muted hover:bg-surface hover:text-ink"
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
                    >
                      Entrada mínima
                    </th>
                    @for (launch of savedLaunches(); track launch.slug) {
                      <td
                        class="px-4 py-3.5 align-top font-normal tabular-nums sm:px-5"
                        [class.text-ink]="launch.entradaMinima && launch.entradaMinima > 0"
                        [class.text-ink-muted]="!launch.entradaMinima || launch.entradaMinima <= 0"
                      >
                        {{ formatPrice(launch.entradaMinima) }}
                      </td>
                    }
                  </tr>

                  @if (hasAnyPricePerSqm()) {
                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
                      >
                        Preço/m²
                      </th>
                      @for (launch of savedLaunches(); track launch.slug) {
                        <td
                          class="px-4 py-3.5 align-top font-normal tabular-nums sm:px-5"
                          [class.text-ink]="!!launch.precoMetroQuadrado?.trim()"
                          [class.text-ink-muted]="!launch.precoMetroQuadrado?.trim()"
                        >
                          {{ formatValue(launch.precoMetroQuadrado) }}
                        </td>
                      }
                    </tr>
                  }

                  <tr>
                    <th
                      scope="row"
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-3.5 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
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
                        class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-4 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
                      >
                        Condições especiais
                      </th>
                      @for (launch of savedLaunches(); track launch.slug) {
                        <td class="px-4 py-4 align-top font-normal sm:px-5">
                          @if (launch.condicoesEspeciais?.length) {
                            <ul class="space-y-1.5">
                              @for (
                                cond of (launch.condicoesEspeciais ?? []).slice(0, 2);
                                track $index
                              ) {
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
                      class="sticky left-0 z-10 border-r border-border-subtle bg-elevated px-4 py-4 align-top font-medium text-ink-muted shadow-[inset_-1px_0_0_var(--color-border-subtle),4px_0_10px_-6px_rgba(30,29,27,0.14)] sm:px-6"
                    >
                      Principais diferenciais
                    </th>
                    @for (launch of savedLaunches(); track launch.slug) {
                      <td class="px-4 py-4 align-top font-normal sm:px-5">
                        @if (launch.diferenciais.length > 0) {
                          <ul class="space-y-1.5">
                            @for (item of launch.diferenciais.slice(0, 3); track $index) {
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
            }
          } @else if (isHydrating()) {
            <div
              role="status"
              aria-live="polite"
              class="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center text-sm text-ink-muted"
            >
              <span
                aria-hidden="true"
                class="h-6 w-6 animate-spin rounded-full border-2 border-border-strong border-t-brand motion-reduce:animate-none"
              ></span>
              <p>Carregando detalhes dos lançamentos salvos…</p>
            </div>
          } @else {
            <div
              data-testid="unresolved-favorites-empty"
              class="flex flex-col items-center justify-center gap-4 px-6 py-12 text-center"
            >
              <p class="max-w-md text-sm text-ink-muted">
                Os lançamentos salvos nesta lista não estão mais disponíveis no catálogo.
              </p>
              <button
                type="button"
                (click)="clearAll()"
                class="terraco-btn inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-pill border border-border-strong bg-surface px-5 text-[13px] font-medium text-ink hover:bg-canvas"
              >
                Limpar salvos
              </button>
            </div>
          }
        </div>

        @if (savedLaunches().length > 0) {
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
      }
    </dialog>
  `,
})
export class FavoritesTrayComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly favoritesService = inject(FavoritesService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly consentService = inject(ConsentService);
  private readonly utmService = inject(UtmService);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly currentUrl = signal<string>(this.router.url);
  readonly isOnCompararRoute = computed(() => {
    const cleanUrl = this.currentUrl().split(/[?#]/)[0] || '/';
    return cleanUrl === '/comparar';
  });

  readonly isMobileViewport = signal(false);
  readonly hasMobileHorizontalOverflow = signal(false);
  readonly canScrollMobileRight = signal(false);
  readonly mobileScrollIndex = signal(0);

  private readonly pendingHydrations = signal(0);
  private readonly focusRestoreRequest = signal(0);
  private readonly pendingRemovalFocus = signal<{ index: number; request: number }>({
    index: -1,
    request: 0,
  });
  private readonly pendingUndoFocus = signal<{ target: UndoFocusTarget | null; request: number }>({
    target: null,
    request: 0,
  });
  private readonly undoWindowOpen = signal(false);
  private readonly requestedSlugs = new Set<string>();
  private shouldRestoreFocusOnClose = false;
  private returnFocusElement: HTMLElement | null = null;
  private handledComparatorOpenRequest = 0;

  readonly isHydrating = computed(() => this.pendingHydrations() > 0);
  readonly isConsentBannerOpen = computed(() => this.consentService.bannerOpen());
  readonly savedCount = computed(() => this.favoritesService.favorites().length);
  readonly hasFavorites = computed(() => this.savedCount() > 0);
  readonly isUndoVisible = computed(
    () => this.undoWindowOpen() && !this.hasFavorites() && this.favoritesService.canUndoClear(),
  );

  readonly trayPositionClasses = computed(() =>
    this.isConsentBannerOpen()
      ? 'bottom-[var(--terraco-consent-banner-height,16rem)] sm:bottom-[var(--terraco-consent-banner-height,11rem)]'
      : 'bottom-4',
  );

  readonly isOpen = linkedSignal<number, boolean>({
    source: () => this.savedCount(),
    computation: (count, previous) => {
      if (count === 0) {
        return false;
      }
      return previous?.value ?? false;
    },
  });

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly openTriggerRef = viewChild<ElementRef<HTMLButtonElement>>('openTrigger');
  private readonly undoButtonRef = viewChild<ElementRef<HTMLButtonElement>>('undoButton');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly mobileScrollContainerRef =
    viewChild<ElementRef<HTMLDivElement>>('mobileScrollContainer');
  private readonly removeLaunchButtons =
    viewChildren<ElementRef<HTMLButtonElement>>('removeLaunchButton');

  readonly savedLaunches = computed<LancamentoListSummary[]>(() => {
    const favorites = this.favoritesService.favorites();
    if (favorites.length === 0) {
      return [];
    }

    const bySlug = new Map(
      this.lancamentosService.lancamentos().map((launch) => [launch.slug, launch]),
    );

    const matched: LancamentoListSummary[] = [];
    for (const slug of favorites) {
      const launch = bySlug.get(slug);
      if (launch) {
        matched.push(launch);
      }
    }
    return matched;
  });

  readonly unresolvedSlugs = computed<string[]>(() => {
    const favorites = this.favoritesService.favorites();
    if (favorites.length === 0) {
      return [];
    }
    const loadedSlugs = new Set(this.savedLaunches().map((launch) => launch.slug));
    return favorites.filter((slug) => !loadedSlugs.has(slug));
  });

  readonly hasAnyPricePerSqm = computed(() =>
    this.savedLaunches().some((launch) => Boolean(launch.precoMetroQuadrado?.trim())),
  );

  readonly hasAnySpecialConditions = computed(() =>
    this.savedLaunches().some((launch) => (launch.condicoesEspeciais?.length ?? 0) > 0),
  );

  readonly hasExtraMobileLaunches = computed(() => this.savedLaunches().length > 2);

  readonly mobileTrackWidth = computed(() => {
    const count = this.savedLaunches().length;
    return count > 2 ? `${count * 50}%` : '100%';
  });

  readonly mobileGridTemplateColumns = computed(
    () => `repeat(${Math.max(1, this.savedLaunches().length)}, minmax(0, 1fr))`,
  );

  readonly mobileVisibleRangeLabel = computed(() => {
    const total = this.savedLaunches().length;
    if (total <= 2) {
      return '';
    }
    const maxStart = Math.max(0, total - 2);
    const start = Math.min(this.mobileScrollIndex(), maxStart);
    return `${start + 1}–${Math.min(start + 2, total)} de ${total}`;
  });

  readonly savedSlugsParam = computed(() =>
    this.savedLaunches()
      .map((launch) => launch.slug)
      .join(','),
  );

  readonly comparisonShareUrl = computed(() => {
    const origin = this.isBrowser ? window.location.origin : undefined;
    return buildComparisonShareUrl(
      this.savedLaunches().map((launch) => launch.slug),
      origin,
    );
  });

  readonly shareTitle = computed(() => {
    const launches = this.savedLaunches();
    if (launches.length === 0) {
      return `Comparar lançamentos — ${SITE_NAME}`;
    }
    const names = launches.map((item) => item.nome).join(' vs ');
    return `Comparar ${names} — ${SITE_NAME}`;
  });

  readonly shareText = computed(() => {
    const launches = this.savedLaunches();
    if (launches.length === 0) {
      return 'Veja este comparativo de lançamentos no Terraço.';
    }
    const names = launches.map((item) => item.nome).join(', ');
    return `Compare lado a lado no Terraço: ${names}.`;
  });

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

  private readonly backdropDismiss = createDialogBackdropDismissHandlers(
    () => this.dialogRef()?.nativeElement,
    () => this.close(),
  );

  constructor() {
    this.currentUrl.set(this.router.url);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects || event.url);
      });

    this.destroyRef.onDestroy(() => {
      this.undoWindowOpen.set(false);
      this.favoritesService.clearUndoSnapshot();
    });

    effect(() => {
      const request = this.favoritesService.comparatorOpenRequest();
      if (request > this.handledComparatorOpenRequest) {
        this.handledComparatorOpenRequest = request;
        untracked(() => {
          if (this.hasFavorites()) {
            const opener = this.favoritesService.consumeComparatorOpener();
            this.open(opener);
          }
        });
      }
    });

    effect(() => {
      if (this.hasFavorites() && this.undoWindowOpen()) {
        untracked(() => {
          this.undoWindowOpen.set(false);
          this.favoritesService.clearUndoSnapshot();
        });
      }
    });

    if (this.isBrowser) {
      const view = this.document.defaultView;
      if (typeof view?.matchMedia === 'function') {
        const mediaQuery = view.matchMedia('(max-width: 639px)');
        this.isMobileViewport.set(mediaQuery.matches);

        const onViewportChange = (event: MediaQueryListEvent) => {
          this.isMobileViewport.set(event.matches);
        };

        if (typeof mediaQuery.addEventListener === 'function') {
          mediaQuery.addEventListener('change', onViewportChange);
          this.destroyRef.onDestroy(() => {
            mediaQuery.removeEventListener('change', onViewportChange);
          });
        } else if (typeof mediaQuery.addListener === 'function') {
          mediaQuery.addListener(onViewportChange);
          this.destroyRef.onDestroy(() => {
            mediaQuery.removeListener(onViewportChange);
          });
        }
      }

      if (view && typeof view.addEventListener === 'function') {
        const onWindowResize = () => {
          this.syncMobileScrollState();
        };
        view.addEventListener('resize', onWindowResize, { passive: true });
        this.destroyRef.onDestroy(() => {
          view.removeEventListener('resize', onWindowResize);
        });
      }

      effect(() => {
        const favorites = this.favoritesService.favorites();
        if (favorites.length === 0) {
          this.requestedSlugs.clear();
          return;
        }

        const loadedSlugs = new Set(
          this.lancamentosService.lancamentos().map((launch) => launch.slug),
        );
        const missingSlugs = favorites.filter(
          (slug) => !loadedSlugs.has(slug) && !this.requestedSlugs.has(slug),
        );

        if (missingSlugs.length > 0) {
          untracked(() => this.hydrateMissingSlugs(missingSlugs));
        }
      });
    }

    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        if (!dialog) {
          return;
        }
        const shouldOpen = this.isOpen() && this.hasFavorites();
        if (shouldOpen) {
          openModalDialog(dialog, {
            initialFocus: this.closeButtonRef()?.nativeElement,
          });
        } else {
          closeModalDialog(dialog);
        }
      },
    });

    let handledFocusRequest = 0;
    afterRenderEffect({
      write: () => {
        const request = this.focusRestoreRequest();
        if (request === handledFocusRequest || this.isOpen()) {
          return;
        }
        handledFocusRequest = request;
        restoreDialogFocus(
          this.returnFocusElement,
          this.openTriggerRef()?.nativeElement,
          resolveFallbackLandmark(this.document),
        );
        this.returnFocusElement = null;
      },
    });

    let handledRemovalRequest = 0;
    afterRenderEffect({
      write: () => {
        const pending = this.pendingRemovalFocus();
        if (pending.request === handledRemovalRequest) {
          return;
        }
        handledRemovalRequest = pending.request;

        if (this.isOpen() && this.hasFavorites()) {
          const remainingButtons = this.removeLaunchButtons().map((ref) => ref.nativeElement);
          handoffFocusAfterItemRemoval(
            remainingButtons,
            pending.index,
            this.closeButtonRef()?.nativeElement,
          );
          return;
        }

        restoreDialogFocus(
          this.returnFocusElement,
          this.openTriggerRef()?.nativeElement,
          resolveFallbackLandmark(this.document),
        );
        this.returnFocusElement = null;
      },
    });

    let handledUndoFocusRequest = 0;
    afterRenderEffect({
      write: () => {
        const pending = this.pendingUndoFocus();
        if (pending.request === handledUndoFocusRequest || !pending.target) {
          return;
        }
        handledUndoFocusRequest = pending.request;

        if (pending.target === 'undo') {
          restoreDialogFocus(
            this.undoButtonRef()?.nativeElement,
            resolveFallbackLandmark(this.document),
          );
          return;
        }

        if (pending.target === 'openTrigger') {
          restoreDialogFocus(
            this.openTriggerRef()?.nativeElement,
            resolveFallbackLandmark(this.document),
          );
          return;
        }

        restoreDialogFocus(resolveFallbackLandmark(this.document));
      },
    });

    afterRenderEffect({
      read: () => {
        if (!this.isOpen() || !this.isMobileViewport()) {
          this.hasMobileHorizontalOverflow.set(false);
          this.canScrollMobileRight.set(false);
          this.mobileScrollIndex.set(0);
          return;
        }
        // Re-evaluate scroll overflow whenever the saved launches list changes.
        this.savedLaunches();
        this.syncMobileScrollState();
      },
    });
  }

  open(opener?: HTMLElement | null): void {
    if (this.hasFavorites()) {
      this.returnFocusElement = opener ?? null;
      this.shouldRestoreFocusOnClose = true;
      this.isOpen.set(true);
    }
  }

  close(restoreFocus = true): void {
    this.shouldRestoreFocusOnClose = restoreFocus;
    if (!restoreFocus) {
      this.returnFocusElement = null;
    }
    this.isOpen.set(false);
  }

  removeLaunch(slug: string): void {
    const removedIndex = this.savedLaunches().findIndex((launch) => launch.slug === slug);
    this.favoritesService.toggle(slug);
    if (!this.hasFavorites()) {
      this.shouldRestoreFocusOnClose = false;
    }
    if (removedIndex >= 0) {
      this.pendingRemovalFocus.update((current) => ({
        index: removedIndex,
        request: current.request + 1,
      }));
    }
  }

  removeUnresolvedSlugs(): void {
    const unresolved = this.unresolvedSlugs();
    for (const slug of unresolved) {
      this.favoritesService.toggle(slug);
    }
    if (this.isOpen() && this.hasFavorites()) {
      restoreDialogFocus(this.closeButtonRef()?.nativeElement);
    }
  }

  clearAll(): void {
    const hadFavorites = this.hasFavorites();
    this.shouldRestoreFocusOnClose = false;
    this.returnFocusElement = null;
    this.favoritesService.clearAll();
    this.isOpen.set(false);

    if (hadFavorites && this.favoritesService.canUndoClear()) {
      this.undoWindowOpen.set(true);
      this.queueUndoFocus('undo');
    }
  }

  undoClear(): void {
    this.undoWindowOpen.set(false);
    const restored = this.favoritesService.restoreLastCleared();
    this.queueUndoFocus(restored ? 'openTrigger' : 'fallback');
  }

  dismissUndo(): void {
    if (!this.isUndoVisible()) {
      return;
    }
    this.undoWindowOpen.set(false);
    this.favoritesService.clearUndoSnapshot();
    this.queueUndoFocus('fallback');
  }

  onTrayEscape(event: Event): void {
    if (!this.isUndoVisible()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.dismissUndo();
  }

  onDialogClose(): void {
    if (this.isOpen()) {
      this.isOpen.set(false);
    }
    if (this.shouldRestoreFocusOnClose && this.hasFavorites()) {
      this.shouldRestoreFocusOnClose = false;
      this.focusRestoreRequest.update((count) => count + 1);
    } else {
      this.returnFocusElement = null;
    }
  }

  onDialogPointerDown(event: PointerEvent): void {
    this.backdropDismiss.onPointerDown(event);
  }

  onDialogPointerUp(event: PointerEvent): void {
    this.backdropDismiss.onPointerUp(event);
  }

  onMobileComparatorScroll(): void {
    this.syncMobileScrollState();
  }

  formatValue(value: string | undefined): string {
    const trimmed = value?.trim();
    return trimmed ? trimmed : 'Sob consulta';
  }

  formatPrice(value: number | undefined): string {
    return formatPriceOrConsult(value);
  }

  private syncMobileScrollState(): void {
    const total = this.savedLaunches().length;
    if (!this.isOpen() || !this.isMobileViewport() || total <= 2) {
      this.hasMobileHorizontalOverflow.set(false);
      this.canScrollMobileRight.set(false);
      this.mobileScrollIndex.set(0);
      return;
    }

    const container = this.mobileScrollContainerRef()?.nativeElement;
    if (!container) {
      this.hasMobileHorizontalOverflow.set(true);
      this.canScrollMobileRight.set(true);
      this.mobileScrollIndex.set(0);
      return;
    }

    const { scrollLeft, scrollWidth, clientWidth } = container;
    if (clientWidth === 0 && scrollWidth === 0) {
      this.hasMobileHorizontalOverflow.set(true);
      this.canScrollMobileRight.set(true);
      this.mobileScrollIndex.set(0);
      return;
    }

    const hasOverflow = scrollWidth > clientWidth + 1;
    const canScrollRight = hasOverflow && scrollLeft + clientWidth < scrollWidth - 1;
    const columnWidth = clientWidth / 2;
    const maxIndex = Math.max(0, total - 2);
    const nextIndex =
      columnWidth > 0 ? Math.min(maxIndex, Math.max(0, Math.round(scrollLeft / columnWidth))) : 0;

    this.hasMobileHorizontalOverflow.set(hasOverflow);
    this.canScrollMobileRight.set(canScrollRight);
    this.mobileScrollIndex.set(nextIndex);
  }

  private queueUndoFocus(target: UndoFocusTarget): void {
    this.pendingUndoFocus.update((current) => ({
      target,
      request: current.request + 1,
    }));
  }

  private hydrateMissingSlugs(slugs: string[]): void {
    for (const slug of slugs) {
      this.requestedSlugs.add(slug);
    }

    this.pendingHydrations.update((count) => count + slugs.length);

    for (const slug of slugs) {
      void Promise.resolve(this.lancamentosService.loadBySlug(slug))
        .catch(() => undefined)
        .finally(() => {
          this.pendingHydrations.update((count) => Math.max(0, count - 1));
        });
    }
  }
}
