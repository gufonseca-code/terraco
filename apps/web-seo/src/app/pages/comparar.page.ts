import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ShareButtonComponent } from '../components/launches/share-button.component';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import {
  FavoritesService,
  LancamentosService,
  MAX_COMPARISON_SLUGS,
  SITE_NAME,
  UtmService,
  buildComparisonShareUrl,
  buildLaunchShareUrl,
  formatPriceOrConsult,
  parseComparisonSlugs,
  type LancamentoListSummary,
} from '../core';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-comparar-page',
  imports: [NavbarComponent, FooterComponent, RouterLink, ShareButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <app-navbar />

      <main id="main-content" tabindex="-1" class="flex min-h-dvh flex-1 flex-col scroll-mt-[58px]">
        <div class="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-8 pb-20 sm:px-6">
          <!-- Page Header -->
          <section aria-labelledby="comparar-heading" class="mb-8">
            <nav aria-label="Navegação estrutural" class="mb-5">
              <ol class="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <li>
                  <a routerLink="/" class="transition-colors hover:text-ink">Início</a>
                </li>
                <li aria-hidden="true">/</li>
                <li aria-current="page" class="font-medium text-ink">Comparar</li>
              </ol>
            </nav>

            <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div>
                <h1
                  id="comparar-heading"
                  class="font-display text-3xl font-semibold tracking-tight text-ink md:text-4xl"
                >
                  Comparar lançamentos
                </h1>
                <p class="mt-1.5 text-sm text-ink-muted tabular-nums" data-testid="comparar-count">
                  @if (comparedLaunches().length === 0) {
                    Nenhum imóvel selecionado no momento.
                  } @else if (comparedLaunches().length === 1) {
                    1 imóvel selecionado para consulta rápida.
                  } @else if (isSharedQueryMode()) {
                    {{ comparedLaunches().length }} imóveis compartilhados lado a lado.
                  } @else {
                    {{ comparedLaunches().length }} imóveis salvos lado a lado.
                  }
                </p>
              </div>

              @if (comparedLaunches().length > 0) {
                <div class="flex flex-wrap items-center gap-3">
                  <app-share-button
                    data-testid="comparar-share-button"
                    variant="pill"
                    label="Compartilhar comparativo"
                    [ariaLabel]="'Compartilhar link deste comparativo'"
                    [title]="shareTitle()"
                    [url]="comparisonShareUrl()"
                    [text]="shareText()"
                  />

                  @if (isSharedQueryMode()) {
                    <button
                      type="button"
                      data-testid="comparar-save-favorites"
                      (click)="saveSharedToFavorites()"
                      [disabled]="allComparedAlreadyFavorited()"
                      [class]="
                        allComparedAlreadyFavorited()
                          ? 'inline-flex min-h-[44px] items-center gap-2 rounded-pill bg-success-bg px-4 py-2 text-ui-meta font-medium text-brand sm:text-sm'
                          : 'terraco-btn inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-pill bg-surface px-4 py-2 text-ui-meta font-medium text-ink transition-colors hover:bg-border-subtle/70 sm:text-sm'
                      "
                    >
                      @if (allComparedAlreadyFavorited()) {
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          class="h-4 w-4 shrink-0 text-brand"
                        >
                          <path
                            d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
                          />
                        </svg>
                        <span>Salvo nos seus favoritos</span>
                      } @else {
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          class="h-4 w-4 shrink-0 text-ink-muted"
                        >
                          <path
                            d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
                          />
                        </svg>
                        <span>Salvar nos meus favoritos</span>
                      }
                    </button>
                  }
                </div>
              }
            </div>

            <span
              data-testid="comparar-save-status"
              class="sr-only"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              >{{ saveStatusAnnouncement() }}</span
            >
          </section>

          @if (comparedLaunches().length > 0) {
            <!-- Comparison Card -->
            <section
              aria-label="Tabela comparativa de lançamentos"
              class="overflow-hidden rounded-3xl border border-border-subtle bg-elevated shadow-card"
            >
              <div class="overflow-x-auto">
                <table
                  id="comparison-table"
                  data-testid="comparar-table"
                  class="w-full min-w-[680px] table-fixed border-collapse text-left"
                >
                  <colgroup>
                    <col class="w-[160px] sm:w-[190px]" />
                    @for (launch of comparedLaunches(); track launch.slug) {
                      <col />
                    }
                  </colgroup>
                  <thead>
                    <tr class="border-b border-border-subtle">
                      <th
                        scope="col"
                        class="sticky left-0 z-10 w-[180px] bg-elevated px-6 pt-8 pb-6 align-bottom text-xs font-medium tracking-wider text-ink-muted uppercase sm:px-8"
                      >
                        Comparativo
                      </th>

                      @for (launch of comparedLaunches(); track launch.slug) {
                        <th
                          scope="col"
                          [attr.data-testid]="'comparar-col-' + launch.slug"
                          class="min-w-[240px] px-5 pt-8 pb-6 align-top font-normal sm:px-6"
                        >
                          <div
                            class="relative mb-4 aspect-[16/10] overflow-hidden rounded-2xl bg-surface"
                          >
                            <a
                              [routerLink]="['/lancamentos', launch.slug]"
                              class="block h-full w-full"
                            >
                              <img
                                [src]="launch.imagem"
                                [alt]="launch.imagemAlt || launch.nome"
                                [attr.width]="launch.imagemWidth"
                                [attr.height]="launch.imagemHeight"
                                loading="lazy"
                                decoding="async"
                                class="h-full w-full object-cover transition-transform duration-300 ease-out motion-reduce:transition-none hover:scale-[1.02]"
                              />
                            </a>
                            <div class="absolute top-3 right-3 z-10">
                              <app-share-button
                                [attr.data-testid]="'comparar-item-share-' + launch.slug"
                                [title]="launch.nome"
                                [url]="launchShareUrl(launch.slug)"
                                [text]="launch.nome + ' em ' + launch.bairro + ', ' + launch.cidade"
                              />
                            </div>
                          </div>

                          <div class="flex items-start justify-between gap-4">
                            <div class="min-w-0">
                              <h2 class="font-display text-lg font-semibold text-ink">
                                <a
                                  [routerLink]="['/lancamentos', launch.slug]"
                                  class="transition-colors hover:text-brand"
                                >
                                  {{ launch.nome }}
                                </a>
                              </h2>
                              <p class="mt-0.5 text-sm text-ink-muted">{{ launch.bairro }}</p>
                            </div>

                            <button
                              type="button"
                              (click)="removeLaunch(launch.slug)"
                              [attr.aria-label]="'Remover ' + launch.nome + ' do comparativo'"
                              class="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center text-xs font-medium text-ink-muted underline underline-offset-4 transition-colors hover:text-ink"
                            >
                              Remover
                            </button>
                          </div>
                        </th>
                      }
                    </tr>
                  </thead>

                  <tbody class="divide-y divide-border-subtle text-sm">
                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        Dormitórios
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td class="px-5 py-5 text-ink sm:px-6">
                          {{ formatValue(launch.quartos) }}
                        </td>
                      }
                    </tr>

                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        Metragem
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td class="px-5 py-5 text-ink tabular-nums sm:px-6">
                          {{ formatValue(launch.metragem) }}
                        </td>
                      }
                    </tr>

                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        Tipologias
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td class="px-5 py-5 text-ink sm:px-6">
                          {{ formatValue(launch.tipologias) }}
                        </td>
                      }
                    </tr>

                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        Vagas
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td class="px-5 py-5 text-ink tabular-nums sm:px-6">
                          {{ formatValue(launch.vagas) }}
                        </td>
                      }
                    </tr>

                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        Entrega
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td class="px-5 py-5 text-ink tabular-nums sm:px-6">
                          {{ formatValue(launch.entrega) }}
                        </td>
                      }
                    </tr>

                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        A partir de
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td
                          class="px-5 py-5 tabular-nums sm:px-6"
                          [class.font-semibold]="
                            typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0
                          "
                          [class.text-brand]="
                            typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0
                          "
                          [class.text-ink]="
                            typeof launch.precoAPartirDe !== 'number' || launch.precoAPartirDe <= 0
                          "
                        >
                          {{ formatPrice(launch.precoAPartirDe) }}
                        </td>
                      }
                    </tr>

                    <tr>
                      <th
                        scope="row"
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        Entrada mínima
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td
                          class="px-5 py-5 tabular-nums sm:px-6"
                          [class.text-ink]="launch.entradaMinima && launch.entradaMinima > 0"
                          [class.text-ink-muted]="
                            !launch.entradaMinima || launch.entradaMinima <= 0
                          "
                        >
                          {{ formatPrice(launch.entradaMinima) }}
                        </td>
                      }
                    </tr>

                    @if (hasAnyPricePerSqm()) {
                      <tr>
                        <th
                          scope="row"
                          class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                        >
                          Preço/m²
                        </th>
                        @for (launch of comparedLaunches(); track launch.slug) {
                          <td
                            class="px-5 py-5 tabular-nums sm:px-6"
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
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 font-medium text-ink-muted sm:px-8"
                      >
                        Construtora
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td class="px-5 py-5 text-ink sm:px-6">
                          {{ formatValue(launch.construtora) }}
                        </td>
                      }
                    </tr>

                    @if (hasAnySpecialConditions()) {
                      <tr>
                        <th
                          scope="row"
                          class="sticky left-0 z-10 bg-elevated px-6 py-5 align-top font-medium text-ink-muted sm:px-8"
                        >
                          Condições especiais
                        </th>
                        @for (launch of comparedLaunches(); track launch.slug) {
                          <td class="px-5 py-5 align-top text-ink sm:px-6">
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
                        class="sticky left-0 z-10 bg-elevated px-6 py-5 align-top font-medium text-ink-muted sm:px-8"
                      >
                        Principais diferenciais
                      </th>
                      @for (launch of comparedLaunches(); track launch.slug) {
                        <td class="px-5 py-5 align-top text-ink sm:px-6">
                          @if (launch.diferenciais.length > 0) {
                            <ul class="space-y-1.5">
                              @for (entry of launch.diferenciais.slice(0, 3); track $index) {
                                <li class="flex items-start gap-2">
                                  <span
                                    aria-hidden="true"
                                    class="mt-2 h-1.5 w-1.5 shrink-0 rounded-pill bg-brand"
                                  ></span>
                                  <span>{{ entry }}</span>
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

              <!-- Card Footer -->
              <footer
                class="flex flex-col items-center justify-between gap-4 border-t border-border-subtle bg-canvas/50 px-6 py-6 sm:flex-row sm:px-8"
              >
                <p class="text-center text-sm text-ink-muted sm:text-left">
                  Sem compromisso. Enviamos plantas, tabela e condições direto no seu WhatsApp.
                </p>

                <a
                  [href]="whatsappComparatorHref()"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="terraco-btn terraco-btn-moss inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2.5 rounded-pill bg-brand px-6 py-3 text-sm font-medium text-ink-inverse shadow-chip transition-colors hover:bg-brand-hover"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-4 w-4 shrink-0"
                  >
                    <path
                      d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
                    />
                  </svg>
                  <span>Receber esse comparativo no meu WhatsApp</span>
                </a>
              </footer>
            </section>
          } @else {
            <!-- Empty State -->
            <section
              data-testid="comparar-empty-state"
              class="flex flex-col items-center justify-center rounded-3xl border border-border-subtle bg-elevated px-6 py-16 text-center shadow-card"
            >
              <div
                aria-hidden="true"
                class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-surface text-brand"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="h-6 w-6"
                >
                  <path
                    d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
                  />
                </svg>
              </div>
              <h2 class="font-display text-2xl font-medium text-ink">
                Nenhum lançamento para comparar
              </h2>
              <p class="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
                Salve seus lançamentos favoritos no catálogo para comparar dormitórios, metragem,
                vagas e valores lado a lado — ou abra um link compartilhado.
              </p>
              <a
                routerLink="/lancamentos"
                data-testid="comparar-empty-cta"
                class="terraco-btn terraco-btn-moss mt-6 inline-flex min-h-[44px] items-center justify-center rounded-pill bg-brand px-6 py-3 text-sm font-medium text-ink-inverse shadow-chip transition-colors hover:bg-brand-hover"
              >
                Explorar lançamentos
              </a>
            </section>
          }
        </div>
      </main>

      <app-footer />
    </div>
  `,
})
export class CompararPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly seoService = inject(SeoService);
  private readonly utmService = inject(UtmService);

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly saveStatusAnnouncement = signal('');

  readonly rawImoveisParam = computed(() => this.queryParamMap().get('imoveis'));
  readonly isSharedQueryMode = computed(() => this.rawImoveisParam() !== null);

  readonly catalogBySlug = computed(
    () => new Map(this.lancamentosService.lancamentos().map((item) => [item.slug, item])),
  );

  readonly comparedSlugs = computed<string[]>(() => {
    const validSlugs = new Set(this.catalogBySlug().keys());
    const rawParam = this.rawImoveisParam();

    if (rawParam !== null) {
      return parseComparisonSlugs(rawParam, validSlugs, MAX_COMPARISON_SLUGS);
    }

    return parseComparisonSlugs(
      this.favoritesService.favorites().join(','),
      validSlugs,
      MAX_COMPARISON_SLUGS,
    );
  });

  readonly comparedLaunches = computed<LancamentoListSummary[]>(() => {
    const bySlug = this.catalogBySlug();
    const matched: LancamentoListSummary[] = [];
    for (const slug of this.comparedSlugs()) {
      const launch = bySlug.get(slug);
      if (launch) {
        matched.push(launch);
      }
    }
    return matched;
  });

  readonly allComparedAlreadyFavorited = computed(() => {
    const slugs = this.comparedSlugs();
    if (slugs.length === 0) {
      return false;
    }
    const localSet = new Set(this.favoritesService.favorites());
    return slugs.every((slug) => localSet.has(slug));
  });

  readonly hasAnyPricePerSqm = computed(() =>
    this.comparedLaunches().some((launch) => Boolean(launch.precoMetroQuadrado?.trim())),
  );

  readonly hasAnySpecialConditions = computed(() =>
    this.comparedLaunches().some((launch) => (launch.condicoesEspeciais?.length ?? 0) > 0),
  );

  readonly comparisonShareUrl = computed(() => {
    const origin = isPlatformBrowser(this.platformId) ? window.location.origin : undefined;
    return buildComparisonShareUrl(this.comparedSlugs(), origin);
  });

  readonly shareTitle = computed(() => {
    const launches = this.comparedLaunches();
    if (launches.length === 0) {
      return `Comparar lançamentos — ${SITE_NAME}`;
    }
    const names = launches.map((item) => item.nome).join(' vs ');
    return `Comparar ${names} — ${SITE_NAME}`;
  });

  readonly shareText = computed(() => {
    const launches = this.comparedLaunches();
    if (launches.length === 0) {
      return 'Veja este comparativo de lançamentos no Terraço.';
    }
    const names = launches.map((item) => item.nome).join(', ');
    return `Compare lado a lado no Terraço: ${names}.`;
  });

  readonly whatsappComparatorHref = computed(() => {
    const launches = this.comparedLaunches();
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
    effect(() => {
      this.seoService.updateCompararMeta(this.comparedLaunches());
    });
  }

  launchShareUrl(slug: string): string {
    const origin = isPlatformBrowser(this.platformId) ? window.location.origin : undefined;
    return buildLaunchShareUrl(slug, origin);
  }

  saveSharedToFavorites(): void {
    const slugs = this.comparedSlugs();
    if (slugs.length === 0) {
      return;
    }

    const added = this.favoritesService.merge(slugs);
    if (added > 0) {
      this.saveStatusAnnouncement.set(
        added === 1
          ? '1 lançamento salvo nos seus favoritos.'
          : `${added} lançamentos salvos nos seus favoritos.`,
      );
    } else {
      this.saveStatusAnnouncement.set('Esses lançamentos já estão nos seus favoritos.');
    }
  }

  removeLaunch(slug: string): void {
    if (this.isSharedQueryMode()) {
      const remaining = this.comparedSlugs().filter((item) => item !== slug);
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          imoveis: remaining.length > 0 ? remaining.join(',') : '',
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      return;
    }

    this.favoritesService.toggle(slug);
  }

  formatValue(value: string | undefined): string {
    const trimmed = value?.trim();
    return trimmed ? trimmed : 'Sob consulta';
  }

  formatPrice(value: number | undefined): string {
    return formatPriceOrConsult(value);
  }
}
