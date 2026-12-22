import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BAIRROS_BH, type BairroListSummary } from '../../core/bairros.data';
import { BairrosService } from '../../core/bairros.service';
import {
  ANY_REGION_OPTION,
  GUIDED_TIPOLOGIA_OPTIONS,
  type GuidedTipologiaOption,
} from '../../core/filter-taxonomy';
import { LancamentosService } from '../../core/lancamentos.service';
import {
  type LancamentoListSummary,
  OBJETIVO_OPTIONS,
  type ObjetivoOption,
  filterLancamentos,
  formatCurrencyBRL,
} from '../../core/lancamentos.data';
import {
  type NeighborhoodGuideNavItem,
  NeighborhoodGuidesNavComponent,
} from '../shared/neighborhood-guides-nav.component';
import { SectionHandoffComponent } from '../shared/section-handoff.component';

interface GuidedMatchPreview {
  readonly item: LancamentoListSummary;
  readonly reason: string;
  readonly priceLabel: string | null;
}

const MAX_INLINE_MATCHES = 3;

@Component({
  selector: 'app-guided-discovery',
  imports: [RouterLink, NeighborhoodGuidesNavComponent, SectionHandoffComponent],
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      aria-labelledby="guided-discovery-heading"
      class="border-t border-border-subtle bg-surface py-12 sm:py-16 lg:py-24"
    >
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-2xl space-y-2 sm:space-y-3">
          <h2
            id="guided-discovery-heading"
            class="font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-heading tracking[-0.025em] text-ink"
          >
            Qual momento combina com você?
          </h2>
          <p class="text-body-sm font-normal leading-body text-ink-muted sm:text-body-md">
            Combine objetivo, tipologia e região sem cadastro.
          </p>
        </div>

        <div
          class="mt-7 divide-y divide-border-subtle border-y border-border-subtle sm:mt-9 lg:mt-10"
        >
          <div
            role="group"
            aria-labelledby="guided-objetivo-label"
            class="grid gap-2.5 py-4 sm:py-5 lg:grid-cols-[12rem_1fr] lg:items-center lg:gap-8"
          >
            <span
              id="guided-objetivo-label"
              class="text-ui-label font-medium leading-label text-ink"
            >
              Seu objetivo
            </span>
            <div class="flex flex-wrap gap-2">
              @for (option of objetivoOptions; track option) {
                <button
                  type="button"
                  [attr.aria-pressed]="objetivo() === option"
                  (click)="toggleObjetivo(option)"
                  [class]="segmentClass(objetivo() === option)"
                >
                  {{ option }}
                </button>
              }
            </div>
          </div>

          <div
            role="group"
            aria-labelledby="guided-tipologia-label"
            class="grid gap-2.5 py-4 sm:py-5 lg:grid-cols-[12rem_1fr] lg:items-center lg:gap-8"
          >
            <span
              id="guided-tipologia-label"
              class="text-ui-label font-medium leading-label text-ink"
            >
              Tipologia
            </span>
            <div class="flex flex-wrap gap-2">
              @for (option of tipologiaOptions; track option) {
                <button
                  type="button"
                  [attr.aria-pressed]="tipologia() === option"
                  (click)="toggleTipologia(option)"
                  [class]="segmentClass(tipologia() === option)"
                >
                  {{ option }}
                </button>
              }
            </div>
          </div>

          <div
            role="group"
            aria-labelledby="guided-regiao-label"
            class="grid gap-2.5 py-4 sm:py-5 lg:grid-cols-[12rem_1fr] lg:items-center lg:gap-8"
          >
            <span id="guided-regiao-label" class="text-ui-label font-medium leading-label text-ink">
              Região de BH
            </span>
            <div class="flex flex-wrap gap-2">
              @for (option of regiaoOptions(); track option) {
                <button
                  type="button"
                  [attr.aria-pressed]="regiao() === option"
                  (click)="toggleRegiao(option)"
                  [class]="segmentClass(regiao() === option)"
                >
                  {{ option }}
                </button>
              }
            </div>
          </div>
        </div>

        <div
          class="mt-6 flex flex-col gap-4 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
        >
          <div class="max-w-xl text-body-sm font-normal leading-body text-ink-muted">
            @if (hasSelection()) {
              @if (matchedLancamentos().length > 0) {
                <p class="font-medium tabular-nums text-ink">
                  {{ matchedSummary() }}
                </p>
              } @else {
                <p>
                  Nenhum lançamento exato com essa combinação. Explore o catálogo completo em BH.
                </p>
              }
            } @else {
              <p>
                Escolha uma ou mais opções para ver quais lançamentos combinam com o seu momento.
              </p>
            }
          </div>

          <div class="flex flex-wrap items-center gap-4">
            <a
              [routerLink]="['/lancamentos']"
              [queryParams]="ctaQueryParams()"
              class="terraco-btn inline-flex min-h-[44px] w-fit shrink-0 items-center justify-center rounded-pill bg-action px-6 py-2.5 text-ui-label font-medium leading-label text-white hover:bg-action-hover tabular-nums"
            >
              {{ ctaLabel() }}
            </a>

            @if (hasSelection()) {
              <button
                type="button"
                (click)="clearSelections()"
                class="terraco-link-nav inline-flex min-h-[44px] cursor-pointer items-center px-3.5 text-ui-label font-normal text-ink-muted hover:text-ink focus-visible:text-ink"
              >
                Limpar
              </button>
            }
          </div>
        </div>

        @if (inlineMatches().length > 0) {
          <div
            aria-live="polite"
            data-testid="guided-discovery-matches"
            class="mt-6 grid gap-4 border-t border-border-subtle pt-6 sm:mt-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6"
          >
            @for (match of inlineMatches(); track match.item.slug) {
              <article
                class="group flex flex-col justify-between gap-3 border-b border-border-subtle pb-4 last:border-b-0 last:pb-0 sm:border-b-0 sm:border-l sm:border-border-subtle sm:pl-5 sm:pb-0 sm:first:border-l-0 sm:first:pl-0"
              >
                <div class="space-y-1.5">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <p class="text-ui-caption font-medium tracking-label text-brand">
                      {{ match.item.bairro }}
                    </p>
                    @if (match.priceLabel) {
                      <p class="text-ui-meta font-medium text-ink tabular-nums">
                        {{ match.priceLabel }}
                      </p>
                    }
                  </div>

                  <h3
                    class="font-display text-[1.125rem] font-medium not-italic leading-title tracking-title text-ink"
                  >
                    <a
                      [routerLink]="['/lancamentos', match.item.slug]"
                      class="transition-colors duration-150 hover:text-action-hover"
                    >
                      {{ match.item.nome }}
                    </a>
                  </h3>

                  <p class="text-ui-label font-normal leading-prose text-ink-muted">
                    {{ match.reason }}
                  </p>
                </div>

                <a
                  [routerLink]="['/lancamentos', match.item.slug]"
                  class="terraco-link-editorial inline-flex min-h-[40px] w-fit items-center gap-1.5 text-ui-meta font-medium text-ink hover:text-action-hover focus-visible:text-action-hover"
                >
                  <span>Conhecer lançamento</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="terraco-link-arrow h-4 w-4 shrink-0"
                  >
                    <path d="M4.5 10h11" />
                    <path d="m11 5.5 4.5 4.5-4.5 4.5" />
                  </svg>
                </a>
              </article>
            }
          </div>
        }

        <div
          class="mt-8 flex flex-col gap-2 border-t border-border-subtle pt-5 sm:mt-10 sm:flex-row sm:items-center sm:justify-between sm:gap-3 lg:mt-12"
        >
          <app-neighborhood-guides-nav
            ariaLabel="Guias de bairros na descoberta"
            heading="Guias de bairros em BH"
            variant="discovery"
            [guides]="neighborhoodGuideLinks()"
          />

          <app-section-handoff label="Como funciona o atendimento" targetId="como-funciona" />
        </div>
      </div>
    </section>
  `,
})
export class GuidedDiscoveryComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);

  readonly objetivoOptions = OBJETIVO_OPTIONS;
  readonly tipologiaOptions = GUIDED_TIPOLOGIA_OPTIONS;
  readonly regiaoOptions = computed<readonly string[]>(() => [
    ...this.lancamentosService.quickNeighborhoods(),
    ANY_REGION_OPTION,
  ]);
  readonly neighborhoodGuides = computed<readonly BairroListSummary[]>(() => {
    const loaded = this.bairrosService.bairros();
    if (loaded.length > 0) {
      return loaded;
    }
    return BAIRROS_BH.filter((bairro) => bairro.published !== false)
      .slice()
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  });
  readonly neighborhoodGuideLinks = computed<readonly NeighborhoodGuideNavItem[]>(() =>
    this.neighborhoodGuides().map((guide) => ({
      label: guide.nome,
      route: `/bairros/${guide.slug}`,
    })),
  );

  readonly objetivo = signal<ObjetivoOption | null>(null);
  readonly tipologia = signal<GuidedTipologiaOption | null>(null);
  readonly regiao = signal<string | null>(null);

  readonly hasSelection = computed(
    () => this.objetivo() !== null || this.tipologia() !== null || this.regiao() !== null,
  );

  readonly matchedLancamentos = computed(() => {
    const selectedRegiao = this.regiao();
    const bairro =
      selectedRegiao && selectedRegiao !== ANY_REGION_OPTION ? selectedRegiao : 'Todos';
    const selectedTipologia = this.tipologia() ?? 'Todas';
    const selectedObjetivo = this.objetivo();

    return filterLancamentos(
      '',
      'Todos',
      this.lancamentosService.lancamentos(),
      selectedTipologia,
      selectedObjetivo,
      bairro,
    );
  });

  readonly inlineMatches = computed<readonly GuidedMatchPreview[]>(() => {
    if (!this.hasSelection()) {
      return [];
    }
    const selectedObjetivo = this.objetivo();
    return this.matchedLancamentos()
      .slice(0, MAX_INLINE_MATCHES)
      .map((item) => ({
        item,
        reason: this.buildMatchReason(item, selectedObjetivo),
        priceLabel:
          typeof item.precoAPartirDe === 'number' && item.precoAPartirDe > 0
            ? `A partir de ${formatCurrencyBRL(item.precoAPartirDe)}`
            : null,
      }));
  });

  readonly matchedSummary = computed(() => {
    const matches = this.matchedLancamentos();
    const names = matches.map((item) => item.nome).join(', ');
    if (matches.length === 1) {
      return `1 lançamento combina com sua seleção: ${names}.`;
    }
    return `${matches.length} lançamentos combinam com sua seleção: ${names}.`;
  });

  readonly ctaLabel = computed(() => {
    if (!this.hasSelection()) {
      return 'Explorar lançamentos';
    }
    const count = this.matchedLancamentos().length;
    if (count === 0) {
      return 'Explorar lançamentos';
    }
    if (count === 1) {
      return 'Ver 1 lançamento recomendado';
    }
    return `Ver ${count} lançamentos recomendados`;
  });

  readonly ctaQueryParams = computed<Record<string, string>>((): Record<string, string> => {
    if (!this.hasSelection() || this.matchedLancamentos().length === 0) {
      return {};
    }

    const params: Record<string, string> = {};
    const selectedRegiao = this.regiao();
    if (selectedRegiao && selectedRegiao !== ANY_REGION_OPTION) {
      params['bairro'] = selectedRegiao;
    }

    const selectedTipologia = this.tipologia();
    if (selectedTipologia) {
      params['tipologia'] = selectedTipologia;
    }

    const selectedObjetivo = this.objetivo();
    if (selectedObjetivo) {
      params['objetivo'] = selectedObjetivo;
    }

    return params;
  });

  toggleObjetivo(option: ObjetivoOption): void {
    this.objetivo.update((current) => (current === option ? null : option));
  }

  toggleTipologia(option: GuidedTipologiaOption): void {
    this.tipologia.update((current) => (current === option ? null : option));
  }

  toggleRegiao(option: string): void {
    this.regiao.update((current) => (current === option ? null : option));
  }

  clearSelections(): void {
    this.objetivo.set(null);
    this.tipologia.set(null);
    this.regiao.set(null);
  }

  private buildMatchReason(
    item: LancamentoListSummary,
    selectedObjetivo: ObjetivoOption | null,
  ): string {
    const specs = `${item.quartos} · ${item.metragem}`;
    const entrega = item.entrega?.trim() ? ` · entrega ${item.entrega.trim()}` : '';

    if (selectedObjetivo === 'Sair do aluguel') {
      if (typeof item.entradaMinima === 'number' && item.entradaMinima > 0) {
        return `Entrada a partir de ${formatCurrencyBRL(item.entradaMinima)} no ${item.bairro}: ${specs}${entrega}.`;
      }
      if (typeof item.precoAPartirDe === 'number' && item.precoAPartirDe > 0) {
        return `Opção residencial no ${item.bairro} a partir de ${formatCurrencyBRL(item.precoAPartirDe)}: ${specs}${entrega}.`;
      }
      return `Opção residencial no ${item.bairro}: ${specs}${entrega}.`;
    }
    if (selectedObjetivo === 'Dar um upgrade') {
      return `Mais espaço e conforto no ${item.bairro}: ${specs}${entrega}.`;
    }
    if (selectedObjetivo === 'Investir') {
      return `Perfil de alta liquidez no ${item.bairro}: ${specs}${entrega}.`;
    }
    return `${specs} no ${item.bairro}${entrega}.`;
  }

  segmentClass(selected: boolean): string {
    const base =
      'terraco-m3-chip inline-flex min-h-[44px] w-auto cursor-pointer items-center justify-center border px-4 py-2 text-center text-ui-meta leading-ui sm:px-4.5 sm:text-ui-label';
    if (selected) {
      return `${base} border-ink bg-ink font-medium text-ink-inverse shadow-chip hover:bg-ink/90`;
    }
    return `${base} border-border-subtle bg-canvas font-normal text-ink hover:border-border-strong hover:bg-elevated`;
  }
}
