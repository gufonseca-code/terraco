import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LancamentosService } from '../../core/lancamentos.service';
import { LiveAnnouncerService } from '../../core/live-announcer.service';
import { normalizeSearchText } from '../../core/format.utils';
import {
  type LancamentoSummary,
  formatCurrencyBRL,
  rankLancamentosByObjetivo,
} from '../../core/lancamentos.helpers';
import { SectionHandoffComponent } from '../shared/section-handoff.component';

type ObjetivoOption = 'Sair do aluguel' | 'Dar um upgrade' | 'Investir';
type TipologiaOption = 'Studio ou 1 quarto' | '2 quartos com suíte' | 'Garden ou cobertura';
type RegiaoOption =
  'Estoril / Buritis' | 'Santa Efigênia' | 'Serrano / Castelo' | 'Qualquer região';

interface NeighborhoodGuideLink {
  readonly label: string;
  readonly route: string;
}

interface GuidedMatchPreview {
  readonly item: LancamentoSummary;
  readonly reason: string;
  readonly priceLabel: string | null;
}

const MAX_INLINE_MATCHES = 3;

const OBJETIVO_OPTIONS: readonly ObjetivoOption[] = [
  'Sair do aluguel',
  'Dar um upgrade',
  'Investir',
];

const TIPOLOGIA_OPTIONS: readonly TipologiaOption[] = [
  'Studio ou 1 quarto',
  '2 quartos com suíte',
  'Garden ou cobertura',
];

const REGIAO_OPTIONS: readonly RegiaoOption[] = [
  'Estoril / Buritis',
  'Santa Efigênia',
  'Serrano / Castelo',
  'Qualquer região',
];

const TIPOLOGIA_MATCHERS: Record<
  TipologiaOption,
  { readonly keywords: readonly string[]; readonly query: string }
> = {
  'Studio ou 1 quarto': {
    keywords: ['studio', '1 quarto'],
    query: 'Studio',
  },
  '2 quartos com suíte': {
    keywords: ['2 quartos', '2 suites'],
    query: '2 quartos',
  },
  'Garden ou cobertura': {
    keywords: ['garden', 'cobertura'],
    query: 'Garden',
  },
};

const REGIAO_MATCHERS: Record<
  RegiaoOption,
  { readonly keywords: readonly string[]; readonly query: string | null }
> = {
  'Estoril / Buritis': {
    keywords: ['estoril', 'buritis'],
    query: 'Estoril',
  },
  'Santa Efigênia': {
    keywords: ['santa efigenia'],
    query: 'Santa Efigênia',
  },
  'Serrano / Castelo': {
    keywords: ['serrano', 'castelo'],
    query: 'Serrano',
  },
  'Qualquer região': {
    keywords: [],
    query: null,
  },
};

const NEIGHBORHOOD_GUIDES: readonly NeighborhoodGuideLink[] = [
  { label: 'Estoril', route: '/bairros/estoril' },
  { label: 'Santa Efigênia', route: '/bairros/santa-efigenia' },
  { label: 'Serrano', route: '/bairros/serrano' },
  { label: 'Buritis', route: '/bairros/buritis' },
];

@Component({
  selector: 'app-guided-discovery',
  imports: [RouterLink, SectionHandoffComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      id="descoberta-guiada"
      aria-labelledby="guided-discovery-heading"
      class="border-t border-border-subtle bg-surface py-12 sm:py-16 lg:py-24 scroll-mt-20"
    >
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-2xl space-y-2 sm:space-y-3">
          <h2
            id="guided-discovery-heading"
            class="font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking[-0.025em] text-ink"
          >
            Qual momento combina com você?
          </h2>
          <p class="text-[15px] font-normal leading-[1.55] text-ink-muted sm:text-[16px]">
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
              class="text-[14px] font-medium leading-[1.35] text-ink"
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
              class="text-[14px] font-medium leading-[1.35] text-ink"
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
            <span id="guided-regiao-label" class="text-[14px] font-medium leading-[1.35] text-ink">
              Região de BH
            </span>
            <div class="flex flex-wrap gap-2">
              @for (option of regiaoOptions; track option) {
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
          <div class="max-w-xl text-[15px] font-normal leading-[1.55] text-ink-muted">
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
              class="terraco-btn inline-flex min-h-[44px] w-fit shrink-0 items-center justify-center rounded-pill bg-action px-6 py-2.5 text-[14px] font-medium leading-[1.35] text-white hover:bg-action-hover tabular-nums"
            >
              {{ ctaLabel() }}
            </a>

            @if (hasSelection()) {
              <button
                type="button"
                (click)="clearSelections()"
                class="terraco-link-nav inline-flex min-h-[44px] cursor-pointer items-center px-3.5 text-[14px] font-normal text-ink-muted hover:text-ink focus-visible:text-ink"
              >
                Limpar
              </button>
            }
          </div>
        </div>

        @if (inlineMatches().length > 0) {
          <div
            data-testid="guided-discovery-matches"
            class="mt-6 grid gap-4 border-t border-border-subtle pt-6 sm:mt-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6"
          >
            @for (match of inlineMatches(); track match.item.slug) {
              <article
                class="group flex flex-col justify-between gap-3 border-b border-border-subtle pb-4 last:border-b-0 last:pb-0 sm:border-b-0 sm:border-l sm:border-border-subtle sm:pl-5 sm:pb-0 sm:first:border-l-0 sm:first:pl-0"
              >
                <div class="space-y-1.5">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <p class="text-[12px] font-medium tracking-[0.02em] text-brand">
                      {{ match.item.bairro }}
                    </p>
                    @if (match.priceLabel) {
                      <p class="text-[13px] font-medium text-ink tabular-nums">
                        {{ match.priceLabel }}
                      </p>
                    }
                  </div>

                  <h3
                    class="font-display text-[1.125rem] font-medium not-italic leading-[1.2] tracking-[-0.015em] text-ink"
                  >
                    <a
                      [routerLink]="['/lancamentos', match.item.slug]"
                      class="transition-colors duration-150 hover:text-action-hover"
                    >
                      {{ match.item.nome }}
                    </a>
                  </h3>

                  <p class="text-[14px] font-normal leading-[1.5] text-ink-muted">
                    {{ match.reason }}
                  </p>
                </div>

                <a
                  [routerLink]="['/lancamentos', match.item.slug]"
                  class="terraco-link-editorial inline-flex min-h-[40px] w-fit items-center gap-1.5 text-[13px] font-medium text-ink hover:text-action-hover focus-visible:text-action-hover"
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
          <nav
            aria-label="Guias de bairros em BH"
            class="flex flex-wrap items-center gap-x-6 gap-y-1 text-[14px]"
          >
            <span class="font-medium text-ink">Guias de bairros em BH</span>
            @for (guide of neighborhoodGuides; track guide.route) {
              <a
                [routerLink]="guide.route"
                class="terraco-link-nav inline-flex min-h-[44px] items-center px-3 font-normal text-ink-muted hover:text-ink focus-visible:text-ink"
              >
                {{ guide.label }}
              </a>
            }
          </nav>

          <app-section-handoff label="Como funciona o atendimento" targetId="como-funciona" />
        </div>
      </div>
    </section>
  `,
})
export class GuidedDiscoveryComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly objetivoOptions = OBJETIVO_OPTIONS;
  readonly tipologiaOptions = TIPOLOGIA_OPTIONS;
  readonly regiaoOptions = REGIAO_OPTIONS;
  readonly neighborhoodGuides = NEIGHBORHOOD_GUIDES;

  readonly objetivo = signal<ObjetivoOption | null>(null);
  readonly tipologia = signal<TipologiaOption | null>(null);
  readonly regiao = signal<RegiaoOption | null>(null);

  readonly hasSelection = computed(
    () => this.objetivo() !== null || this.tipologia() !== null || this.regiao() !== null,
  );

  readonly matchedLancamentos = computed(() => {
    const items = this.lancamentosService.lancamentos();
    const selectedTipologia = this.tipologia();
    const selectedRegiao = this.regiao();
    const selectedObjetivo = this.objetivo();

    const filtered = items.filter((item) => {
      if (selectedRegiao && selectedRegiao !== 'Qualquer região') {
        const regiaoText = normalizeSearchText(`${item.bairro} ${item.resumo}`);
        const regiaoKeywords = REGIAO_MATCHERS[selectedRegiao].keywords;
        const matchesRegiao = regiaoKeywords.some((keyword) => regiaoText.includes(keyword));
        if (!matchesRegiao) {
          return false;
        }
      }

      if (selectedTipologia) {
        const tipologiaText = normalizeSearchText(
          `${item.quartos} ${item.tipologias} ${item.resumo}`,
        );
        const tipologiaKeywords = TIPOLOGIA_MATCHERS[selectedTipologia].keywords;
        const matchesTipologia = tipologiaKeywords.some((keyword) =>
          tipologiaText.includes(keyword),
        );
        if (!matchesTipologia) {
          return false;
        }
      }

      return true;
    });

    return rankLancamentosByObjetivo(filtered, selectedObjetivo);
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
    if (selectedRegiao) {
      const regiaoQuery = REGIAO_MATCHERS[selectedRegiao].query;
      if (regiaoQuery) {
        params['q'] = regiaoQuery;
      }
    }

    const selectedTipologia = this.tipologia();
    if (selectedTipologia) {
      params['tipologia'] = TIPOLOGIA_MATCHERS[selectedTipologia].query;
    }

    const selectedObjetivo = this.objetivo();
    if (selectedObjetivo) {
      params['objetivo'] = selectedObjetivo;
    }

    return params;
  });

  toggleObjetivo(option: ObjetivoOption): void {
    this.objetivo.update((current) => (current === option ? null : option));
    this.announceSelectionState();
  }

  toggleTipologia(option: TipologiaOption): void {
    this.tipologia.update((current) => (current === option ? null : option));
    this.announceSelectionState();
  }

  toggleRegiao(option: RegiaoOption): void {
    this.regiao.update((current) => (current === option ? null : option));
    this.announceSelectionState();
  }

  clearSelections(): void {
    this.objetivo.set(null);
    this.tipologia.set(null);
    this.regiao.set(null);
    this.announceSelectionState();
  }

  private announceSelectionState(): void {
    if (!this.hasSelection()) {
      this.liveAnnouncer.announce(
        'Filtros limpos. Escolha uma ou mais opções para ver quais lançamentos combinam com o seu momento.',
      );
      return;
    }

    if (this.matchedLancamentos().length > 0) {
      this.liveAnnouncer.announce(this.matchedSummary());
      return;
    }

    this.liveAnnouncer.announce(
      'Nenhum lançamento exato com essa combinação. Explore o catálogo completo em BH.',
    );
  }

  private buildMatchReason(
    item: LancamentoSummary,
    selectedObjetivo: ObjetivoOption | null,
  ): string {
    const specs = `${item.quartos} · ${item.metragem}`;
    const entrega = item.entrega?.trim() ? ` · entrega ${item.entrega.trim()}` : '';

    if (selectedObjetivo === 'Sair do aluguel') {
      return `Combina para sair do aluguel: ${specs} com fluxo facilitado na planta${entrega}.`;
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
      'terraco-m3-chip inline-flex min-h-[42px] w-auto cursor-pointer items-center justify-center border px-4 py-2 text-center text-[13px] leading-[1.3] sm:min-h-[44px] sm:px-4.5 sm:text-[14px]';
    if (selected) {
      return `${base} border-ink bg-ink font-medium text-ink-inverse shadow-chip hover:bg-ink/90`;
    }
    return `${base} border-border-subtle bg-canvas font-normal text-ink hover:border-border-strong hover:bg-elevated`;
  }
}
