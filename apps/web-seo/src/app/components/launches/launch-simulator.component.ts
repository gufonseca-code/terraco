import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import {
  UtmService,
  formatCurrencyBRL,
  type Lancamento,
  type LaunchDirectFlowConfig,
  type LaunchRentalStudy,
} from '../../core';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';

const MIN_PROPERTY_VALUE = 250_000;
const MAX_PROPERTY_VALUE = 2_000_000;
const PROPERTY_VALUE_STEP = 10_000;
const DEFAULT_PROPERTY_VALUE = 450_000;
const MAX_ENTRY_RATIO = 0.8;
const ANNUAL_INTEREST_RATE = 0.0999;
const MONTHLY_INTEREST_RATE = Math.pow(1 + ANNUAL_INTEREST_RATE, 1 / 12) - 1;

const DOWN_PAYMENT_PRESETS = [10, 20, 30] as const;

interface FgtsPreset {
  readonly value: number;
  readonly label: string;
}

const FGTS_PRESETS: readonly FgtsPreset[] = [
  { value: 0, label: 'R$ 0' },
  { value: 30_000, label: 'R$ 30 mil' },
  { value: 60_000, label: 'R$ 60 mil' },
  { value: 100_000, label: 'R$ 100 mil' },
];

const TERM_YEAR_PRESETS = [20, 30, 35] as const;

type SimulatorMode = 'direct' | 'rental';
type DirectPlanType = 'equal' | 'hybrid';

function resolveInitialPropertyValue(item: Lancamento): number {
  const price = item.precoAPartirDe;
  if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
    return Math.min(MAX_PROPERTY_VALUE, Math.max(MIN_PROPERTY_VALUE, price));
  }
  return DEFAULT_PROPERTY_VALUE;
}

function formatCompactThousandBRL(value: number): string {
  const thousands = value / 1000;
  return Number.isInteger(thousands) ? `R$ ${thousands} mil` : formatCurrencyBRL(value);
}

function formatDecimalPtBr(value: number, digits = 1): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

@Component({
  selector: 'app-launch-simulator',
  imports: [M3ButtonDirective, M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  styles: `
    .simulator-range {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 6px;
      border-radius: 9999px;
      background-color: var(--color-border-subtle);
      cursor: pointer;
    }

    .simulator-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 22px;
      height: 22px;
      border-radius: 9999px;
      background-color: var(--color-brand-primary);
      border: 3px solid var(--color-bg-elevated);
      box-shadow: 0 2px 8px rgba(30, 29, 27, 0.18);
      transition:
        transform 140ms var(--ease-ui),
        background-color 140ms var(--ease-ui);
    }

    .simulator-range::-webkit-slider-thumb:hover {
      background-color: var(--color-brand-primary-hover);
      transform: scale(1.06);
    }

    .simulator-range::-moz-range-thumb {
      width: 22px;
      height: 22px;
      border-radius: 9999px;
      background-color: var(--color-brand-primary);
      border: 3px solid var(--color-bg-elevated);
      box-shadow: 0 2px 8px rgba(30, 29, 27, 0.18);
      transition:
        transform 140ms var(--ease-ui),
        background-color 140ms var(--ease-ui);
    }

    .simulator-range::-moz-range-thumb:hover {
      background-color: var(--color-brand-primary-hover);
      transform: scale(1.06);
    }

    @media (prefers-reduced-motion: reduce) {
      .simulator-range::-webkit-slider-thumb,
      .simulator-range::-moz-range-thumb {
        transition: none;
        transform: none;
      }
    }
  `,
  template: `
    <section
      id="simulador"
      aria-labelledby="simulator-heading"
      data-testid="launch-simulator"
      class="border-t border-border-subtle pt-10 scroll-mt-36"
    >
      @if (directFlow(); as fluxo) {
        <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div class="space-y-1.5">
            <h2
              id="simulator-heading"
              class="font-display text-[clamp(1.25rem,2vw,1.5rem)] font-medium not-italic leading-[1.2] tracking[-0.015em] text-ink"
            >
              @if (simulatorMode() === 'rental' && rentalStudy()) {
                Simule potencial de locação
              } @else {
                Simule fluxo direto com a incorporadora
              }
            </h2>
            <p class="text-[14px] font-normal leading-[1.5] text-ink-muted sm:text-[15px]">
              @if (simulatorMode() === 'rental' && rentalStudy()) {
                Referências brutas de locação tradicional e curta duração no {{ item().bairro }}.
              } @else {
                Sinal de {{ fluxo.sinalPercentual }}% em {{ fluxo.sinalParcelas }}× sem correção e
                saldo em {{ directTermSummary() }} para o {{ item().nome }}.
              }
            </p>
          </div>

          @if (rentalStudy()) {
            <div
              role="group"
              aria-label="Modo da simulação"
              class="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                appM3Chip
                tone="canvas"
                data-testid="simulator-mode-direct"
                [active]="simulatorMode() === 'direct'"
                (click)="setSimulatorMode('direct')"
                [attr.aria-pressed]="simulatorMode() === 'direct'"
                class="inline-flex min-h-[44px] items-center border px-4 py-1.5 text-[13px] whitespace-nowrap sm:min-h-[38px]"
              >
                Fluxo direto
              </button>
              <button
                type="button"
                appM3Chip
                tone="canvas"
                data-testid="simulator-mode-rental"
                [active]="simulatorMode() === 'rental'"
                (click)="setSimulatorMode('rental')"
                [attr.aria-pressed]="simulatorMode() === 'rental'"
                class="inline-flex min-h-[44px] items-center border px-4 py-1.5 text-[13px] whitespace-nowrap sm:min-h-[38px]"
              >
                Locação e renda
              </button>
            </div>
          }
        </div>

        @if (simulatorMode() === 'direct') {
          <div class="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div class="space-y-5 lg:col-span-7">
              <div class="space-y-2.5">
                <div class="flex flex-wrap items-baseline justify-between gap-2">
                  <label for="simulator-direct-value" class="text-[14px] font-normal text-ink">
                    Valor de referência do studio
                  </label>
                  <span
                    data-testid="simulator-property-value-display"
                    class="text-[18px] font-medium leading-[1.2] tracking-[-0.01em] text-ink tabular-nums"
                  >
                    {{ formattedDirectValue() }}
                  </span>
                </div>

                <input
                  id="simulator-direct-value"
                  type="range"
                  [min]="fluxo.valorMinimo"
                  [max]="fluxo.valorMaximo"
                  [step]="fluxo.passo"
                  [value]="directPropertyValue()"
                  (input)="onDirectValueInput($event)"
                  aria-label="Valor de referência do studio para simulação direta"
                  class="simulator-range"
                />

                <div
                  class="flex items-center justify-between gap-2 text-[13px] font-normal text-ink-muted"
                >
                  <span class="tabular-nums">{{ formattedDirectMin() }}</span>
                  <span>Padrão do estudo: R$ 298 mil</span>
                  <span class="tabular-nums">{{ formattedDirectMax() }}</span>
                </div>
              </div>

              <div class="space-y-2">
                <span class="block text-[14px] font-normal text-ink">
                  Modelo de pagamento do saldo (70%)
                </span>
                <div
                  role="group"
                  aria-label="Modelo de pagamento do saldo"
                  class="flex flex-wrap gap-2"
                >
                  <button
                    type="button"
                    appM3Chip
                    tone="canvas"
                    data-testid="direct-plan-equal"
                    [active]="directPlanType() === 'equal'"
                    (click)="selectDirectPlan('equal')"
                    [attr.aria-pressed]="directPlanType() === 'equal'"
                    class="flex min-h-[44px] flex-1 items-center justify-center border px-3.5 py-1.5 text-center text-[13px] leading-[1.3] sm:min-h-[42px]"
                  >
                    Mensais iguais (70%)
                  </button>
                  <button
                    type="button"
                    appM3Chip
                    tone="canvas"
                    data-testid="direct-plan-hybrid"
                    [active]="directPlanType() === 'hybrid'"
                    (click)="selectDirectPlan('hybrid')"
                    [attr.aria-pressed]="directPlanType() === 'hybrid'"
                    class="flex min-h-[44px] flex-1 items-center justify-center border px-3.5 py-1.5 text-center text-[13px] leading-[1.3] sm:min-h-[42px]"
                  >
                    Mensais (40%) + 2 anuais + chaves
                  </button>
                </div>
              </div>

              <div class="grid gap-5 sm:grid-cols-2">
                <div class="space-y-2">
                  <span class="block text-[14px] font-normal text-ink"> Prazo das mensais </span>
                  <div
                    role="group"
                    aria-label="Prazo das mensais em meses"
                    class="flex flex-wrap gap-2"
                  >
                    @for (months of fluxo.prazosMeses; track months) {
                      <button
                        type="button"
                        appM3Chip
                        tone="canvas"
                        [attr.data-testid]="'direct-term-' + months"
                        [active]="directTermMonths() === months"
                        (click)="selectDirectTermMonths(months)"
                        [attr.aria-pressed]="directTermMonths() === months"
                        class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
                      >
                        {{ months }} meses
                      </button>
                    }
                  </div>
                </div>

                <div class="space-y-2">
                  <span class="block text-[14px] font-normal text-ink">
                    Cenário de correção (INCC)
                  </span>
                  <div
                    role="group"
                    aria-label="Cenário de correção pelo INCC"
                    class="flex flex-wrap gap-2"
                  >
                    <button
                      type="button"
                      appM3Chip
                      tone="canvas"
                      data-testid="direct-incc-0"
                      [active]="directInccRate() === 0"
                      (click)="selectDirectInccRate(0)"
                      [attr.aria-pressed]="directInccRate() === 0"
                      class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
                    >
                      Nominal (0%)
                    </button>
                    <button
                      type="button"
                      appM3Chip
                      tone="canvas"
                      data-testid="direct-incc-5"
                      [active]="directInccRate() > 0"
                      (click)="selectDirectInccRate(fluxo.inccSimuladoAnual)"
                      [attr.aria-pressed]="directInccRate() > 0"
                      class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
                    >
                      5% a.a. (simulado)
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Resumo do fluxo direto -->
            <div
              class="flex flex-col justify-between gap-5 rounded-[20px] border border-border-subtle bg-canvas p-5 sm:p-6 lg:col-span-5"
            >
              <div class="space-y-4">
                <div class="space-y-1">
                  <p class="text-[13px] font-normal text-ink-muted">
                    Parcela mensal base ({{ directTermMonths() }}×)
                  </p>
                  <p
                    data-testid="simulator-monthly-payment"
                    class="font-display text-[clamp(1.75rem,3vw,2.125rem)] font-medium not-italic leading-[1.1] tracking-[-0.02em] text-brand tabular-nums"
                  >
                    {{ formattedDirectMonthlyBase() }}
                    <span class="font-sans text-[14px] font-normal text-ink-muted">/mês</span>
                  </p>
                </div>

                <dl class="space-y-2.5 border-t border-border-subtle pt-4">
                  <div class="flex items-baseline justify-between gap-3">
                    <dt class="text-[13px] font-normal text-ink-muted">
                      Sinal ({{ fluxo.sinalPercentual }}% em {{ fluxo.sinalParcelas }}×)
                    </dt>
                    <dd class="text-right text-[14px] font-medium text-ink tabular-nums">
                      {{ fluxo.sinalParcelas }}× {{ formattedDirectSinalInstallment() }}
                    </dd>
                  </div>

                  @if (directPlanType() === 'hybrid') {
                    <div class="flex items-baseline justify-between gap-3">
                      <dt class="text-[13px] font-normal text-ink-muted">
                        2 anuais (meses 12 e 24)
                      </dt>
                      <dd class="text-right text-[14px] font-normal text-ink tabular-nums">
                        2× {{ formattedDirectAnnualBalloon() }}
                      </dd>
                    </div>

                    <div class="flex items-baseline justify-between gap-3">
                      <dt class="text-[13px] font-normal text-ink-muted">
                        Chaves (mês {{ directTermMonths() }})
                      </dt>
                      <dd class="text-right text-[14px] font-normal text-ink tabular-nums">
                        {{ formattedDirectKeysBalloon() }}
                      </dd>
                    </div>
                  }

                  <div
                    class="flex items-baseline justify-between gap-3 border-t border-border-subtle pt-2.5"
                  >
                    <dt class="text-[13px] font-normal text-ink-muted">
                      @if (directInccRate() > 0) {
                        Total projetado (INCC 5% a.a.)
                      } @else {
                        Total nominal (0% INCC)
                      }
                    </dt>
                    <dd
                      data-testid="simulator-direct-total"
                      class="text-right text-[14px] font-semibold text-ink tabular-nums"
                    >
                      {{ formattedDirectTotal() }}
                    </dd>
                  </div>
                </dl>
              </div>

              <div class="space-y-2.5">
                <a
                  [href]="whatsappDirectFlowHref()"
                  target="_blank"
                  rel="noopener noreferrer"
                  appM3Button
                  variant="tonal"
                  data-testid="simulator-whatsapp-cta"
                  class="flex min-h-[46px] w-full items-center justify-center px-5 py-2.5 text-center text-[13px] leading-[1.35]"
                >
                  Enviar fluxo direto no WhatsApp
                </a>
              </div>
            </div>
          </div>

          <p
            class="mt-5 border-t border-border-subtle pt-4 text-[13px] font-normal leading-[1.5] text-ink-muted"
          >
            {{ fluxo.observacao }}
          </p>
        } @else if (rentalStudy(); as rental) {
          <div class="mt-6 space-y-8">
            <div class="space-y-3">
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <h3
                  class="font-display text-[1.125rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink"
                >
                  Locação tradicional (Long-stay)
                </h3>
                <span class="text-[13px] font-normal text-ink-muted">
                  Estimativa comercial bruta mensal e anual
                </span>
              </div>

              <dl
                class="grid grid-cols-1 gap-4 border-y border-border-subtle py-4 sm:grid-cols-3 sm:gap-6"
              >
                @for (option of rental.longaDuracao; track option.configuracao) {
                  <div class="space-y-1">
                    <dt class="text-[13px] font-normal text-ink-muted">
                      {{ option.configuracao }}
                    </dt>
                    <dd class="text-[16px] font-semibold text-ink tabular-nums">
                      {{ formatCurrency(option.mensalBruto) }}/mês
                    </dd>
                    <p class="text-[12px] font-normal text-ink-muted tabular-nums">
                      {{ formatCurrency(option.anualBruto) }}/ano
                      @if (option.detalhe) {
                        <span> · {{ option.detalhe }}</span>
                      }
                    </p>
                  </div>
                }
              </dl>
            </div>

            @if (rental.curtaDuracao; as shortStay) {
              <div class="grid gap-6 lg:grid-cols-12 lg:gap-8">
                <div class="space-y-5 lg:col-span-7">
                  <div class="space-y-1">
                    <h3
                      class="font-display text-[1.125rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink"
                    >
                      Curta duração (Short-stay)
                    </h3>
                    <p class="text-[13px] font-normal text-ink-muted tabular-nums">
                      Base BH ({{ shortStay.fonteMercado }}):
                      {{ shortStay.anunciosAtivosBh }} anúncios ativos (+{{
                        shortStay.crescimentoOfertaAnualPct
                      }}% a.a.) · diária média {{ formatCurrency(shortStay.diariaMediaBh) }} ·
                      ocupação de referência {{ shortStay.ocupacaoBaseBhPct }}%.
                    </p>
                  </div>

                  <div class="space-y-2">
                    <span class="block text-[14px] font-normal text-ink">
                      Valor de aquisição considerado
                    </span>
                    <div
                      role="group"
                      aria-label="Valor de aquisição considerado na simulação"
                      class="flex flex-wrap gap-2"
                    >
                      @for (val of shortStay.valoresReferenciaOpcoes; track val) {
                        <button
                          type="button"
                          appM3Chip
                          tone="canvas"
                          [active]="rentalAcquisitionValue() === val"
                          (click)="selectRentalAcquisitionValue(val)"
                          [attr.aria-pressed]="rentalAcquisitionValue() === val"
                          class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] tabular-nums sm:min-h-[40px]"
                        >
                          {{ formatCompactPrice(val) }}
                        </button>
                      }
                    </div>
                  </div>

                  <div class="space-y-2">
                    <span class="block text-[14px] font-normal text-ink"> Diária média (ADR) </span>
                    <div
                      role="group"
                      aria-label="Diária média estimada"
                      class="flex flex-wrap gap-2"
                    >
                      @for (adr of shortStay.diariasOpcoes; track adr) {
                        <button
                          type="button"
                          appM3Chip
                          tone="canvas"
                          [active]="rentalAdr() === adr"
                          (click)="selectRentalAdr(adr)"
                          [attr.aria-pressed]="rentalAdr() === adr"
                          class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] tabular-nums sm:min-h-[40px]"
                        >
                          {{ formatCurrency(adr)
                          }}{{ adr === shortStay.diariaMediaBh ? ' (média BH)' : '' }}
                        </button>
                      }
                    </div>
                  </div>

                  <div class="space-y-2">
                    <span class="block text-[14px] font-normal text-ink">
                      Taxa de ocupação estimada
                    </span>
                    <div
                      role="group"
                      aria-label="Taxa de ocupação estimada"
                      class="grid grid-cols-2 gap-2 sm:grid-cols-4"
                    >
                      @for (occ of shortStay.ocupacoesOpcoesPct; track occ) {
                        <button
                          type="button"
                          appM3Chip
                          tone="canvas"
                          [attr.data-testid]="'rental-occupancy-' + occ"
                          [active]="rentalOccupancyPct() === occ"
                          (click)="selectRentalOccupancy(occ)"
                          [attr.aria-pressed]="rentalOccupancyPct() === occ"
                          class="flex min-h-[44px] items-center justify-center border px-3 py-1.5 text-[13px] tabular-nums sm:min-h-[40px]"
                        >
                          {{ occ }}%{{ occ === shortStay.ocupacaoBaseBhPct ? ' (BH)' : '' }}
                        </button>
                      }
                    </div>
                  </div>
                </div>

                <!-- Resumo Short-stay -->
                <div
                  class="flex flex-col justify-between gap-5 rounded-[20px] border border-border-subtle bg-canvas p-5 sm:p-6 lg:col-span-5"
                >
                  <div class="space-y-4">
                    <div class="space-y-1">
                      <p class="text-[13px] font-normal text-ink-muted">
                        Receita líquida operacional estimada
                      </p>
                      <p
                        data-testid="simulator-rental-net"
                        class="font-display text-[clamp(1.75rem,3vw,2.125rem)] font-medium not-italic leading-[1.1] tracking-[-0.02em] text-brand tabular-nums"
                      >
                        {{ formattedRentalMonthlyNet() }}
                        <span class="font-sans text-[14px] font-normal text-ink-muted">/mês</span>
                      </p>
                    </div>

                    <dl class="space-y-2.5 border-t border-border-subtle pt-4">
                      <div class="flex items-baseline justify-between gap-3">
                        <dt class="text-[13px] font-normal text-ink-muted">
                          Retorno anual indicativo (pré-IR)
                        </dt>
                        <dd
                          data-testid="simulator-rental-yield"
                          class="text-[14px] font-semibold text-ink tabular-nums"
                        >
                          {{ formattedRentalYieldPct() }} a.a.
                        </dd>
                      </div>

                      <div class="flex items-baseline justify-between gap-3">
                        <dt class="text-[13px] font-normal text-ink-muted">
                          Noites ocupadas / mês
                        </dt>
                        <dd class="text-[14px] font-normal text-ink tabular-nums">
                          {{ formattedRentalNights() }} noites
                        </dd>
                      </div>

                      <div class="flex items-baseline justify-between gap-3">
                        <dt class="text-[13px] font-normal text-ink-muted">Receita bruta mensal</dt>
                        <dd class="text-[14px] font-normal text-ink tabular-nums">
                          {{ formattedRentalMonthlyGross() }}
                        </dd>
                      </div>

                      @if (hasRecurringCosts()) {
                        <div class="flex items-baseline justify-between gap-3">
                          <dt class="text-[13px] font-normal text-ink-muted">
                            Despesas operacionais variáveis
                          </dt>
                          <dd
                            data-testid="simulator-rental-variable-opex"
                            class="text-[14px] font-normal text-ink tabular-nums"
                          >
                            {{ formattedRentalMonthlyVariableOpex() }}
                          </dd>
                        </div>

                        @if (formattedEstimatedMonthlyCondoFee(); as condoFee) {
                          <div class="flex items-baseline justify-between gap-3">
                            <dt class="text-[13px] font-normal text-ink-muted">
                              Condomínio (est.)
                            </dt>
                            <dd
                              data-testid="simulator-rental-condo"
                              class="text-[14px] font-normal text-ink tabular-nums"
                            >
                              {{ condoFee }}/mês
                            </dd>
                          </div>
                        }

                        @if (formattedEstimatedMonthlyIptu(); as iptuFee) {
                          <div class="flex items-baseline justify-between gap-3">
                            <dt class="text-[13px] font-normal text-ink-muted">IPTU (est. 12x)</dt>
                            <dd
                              data-testid="simulator-rental-iptu"
                              class="text-[14px] font-normal text-ink tabular-nums"
                            >
                              {{ iptuFee }}/mês
                            </dd>
                          </div>
                        }
                      } @else {
                        <div class="flex items-baseline justify-between gap-3">
                          <dt class="text-[13px] font-normal text-ink-muted">
                            Despesas operacionais (OpEx)
                          </dt>
                          <dd class="text-[14px] font-normal text-ink tabular-nums">
                            {{ shortStay.opexPadraoPct }}%
                          </dd>
                        </div>
                      }
                    </dl>
                  </div>

                  <a
                    [href]="whatsappRentalHref()"
                    target="_blank"
                    rel="noopener noreferrer"
                    appM3Button
                    variant="tonal"
                    data-testid="simulator-rental-whatsapp-cta"
                    class="flex min-h-[46px] w-full items-center justify-center px-5 py-2.5 text-center text-[13px] leading-[1.35]"
                  >
                    Receber estudo completo no WhatsApp
                  </a>
                </div>
              </div>
            }

            <p
              data-testid="simulator-rental-disclaimer"
              class="border-t border-border-subtle pt-4 text-[13px] font-normal leading-[1.55] text-ink-muted"
            >
              {{ rental.avisoConformidade }}
            </p>
          </div>
        }
      } @else {
        <div class="space-y-1.5">
          <h2
            id="simulator-heading"
            class="font-display text-[clamp(1.25rem,2vw,1.5rem)] font-medium not-italic leading-[1.2] tracking-[-0.015em] text-ink"
          >
            Simule entrada e parcela
          </h2>
          <p class="text-[14px] font-normal leading-[1.5] text-ink-muted sm:text-[15px]">
            Ajuste valor, entrada, FGTS e prazo para estimar o financiamento do {{ item().nome }}.
          </p>
        </div>

        <div class="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
          <!-- Controles da simulação -->
          <div class="space-y-5 lg:col-span-7">
            <div class="space-y-2.5">
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <label for="simulator-property-value" class="text-[14px] font-normal text-ink">
                  Valor do imóvel
                </label>
                <span
                  data-testid="simulator-property-value-display"
                  class="text-[18px] font-medium leading-[1.2] tracking-[-0.01em] text-ink tabular-nums"
                >
                  {{ formattedPropertyValue() }}
                </span>
              </div>

              <input
                id="simulator-property-value"
                type="range"
                [min]="minPropertyValue"
                [max]="maxPropertyValue"
                [step]="propertyValueStep"
                [value]="propertyValue()"
                (input)="onPropertyValueInput($event)"
                aria-label="Valor do imóvel para simulação"
                class="simulator-range"
              />

              <div
                class="flex items-center justify-between gap-2 text-[13px] font-normal text-ink-muted"
              >
                <span class="tabular-nums">{{ formattedMinValue }}</span>
                <span>{{ propertyValueHint() }}</span>
                <span class="tabular-nums">{{ formattedMaxValue }}</span>
              </div>
            </div>

            <div class="space-y-2">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[14px] font-normal text-ink">Entrada em recursos próprios</span>
                <span class="text-[13px] font-normal text-ink-muted tabular-nums">
                  {{ formattedCashDownPayment() }}
                </span>
              </div>
              <div role="group" aria-label="Percentual de entrada" class="flex flex-wrap gap-2">
                @for (percent of downPaymentPresets; track percent) {
                  <button
                    type="button"
                    appM3Chip
                    tone="canvas"
                    [active]="downPaymentPercent() === percent"
                    (click)="selectDownPaymentPercent(percent)"
                    [attr.aria-pressed]="downPaymentPercent() === percent"
                    class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
                  >
                    {{ percent }}%
                  </button>
                }
              </div>
            </div>

            <div class="space-y-2">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[14px] font-normal text-ink">Uso de FGTS</span>
                <span class="text-[13px] font-normal text-ink-muted tabular-nums">
                  {{ formattedFgts() }}
                </span>
              </div>
              <div
                role="group"
                aria-label="Valor estimado de FGTS"
                class="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                @for (preset of fgtsPresets; track preset.value) {
                  <button
                    type="button"
                    appM3Chip
                    tone="canvas"
                    [active]="clampedFgts() === preset.value"
                    (click)="selectFgtsAmount(preset.value)"
                    [attr.aria-pressed]="clampedFgts() === preset.value"
                    class="flex min-h-[44px] items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
                  >
                    {{ preset.label }}
                  </button>
                }
              </div>
            </div>

            <div class="space-y-2">
              <span class="block text-[14px] font-normal text-ink">Prazo de financiamento</span>
              <div
                role="group"
                aria-label="Prazo de financiamento em anos"
                class="flex flex-wrap gap-2"
              >
                @for (years of termYearPresets; track years) {
                  <button
                    type="button"
                    appM3Chip
                    tone="canvas"
                    [active]="termYears() === years"
                    (click)="selectTermYears(years)"
                    [attr.aria-pressed]="termYears() === years"
                    class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
                  >
                    {{ years }} anos
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Resumo da simulação -->
          <div
            class="flex flex-col justify-between gap-5 rounded-[20px] border border-border-subtle bg-canvas p-5 sm:p-6 lg:col-span-5"
          >
            <div class="space-y-4">
              <div class="space-y-1">
                <p class="text-[13px] font-normal text-ink-muted">Parcela mensal estimada</p>
                <p
                  data-testid="simulator-monthly-payment"
                  class="font-display text-[clamp(1.75rem,3vw,2.125rem)] font-medium not-italic leading-[1.1] tracking-[-0.02em] text-brand tabular-nums"
                >
                  {{ formattedMonthlyPayment() }}
                  <span class="font-sans text-[14px] font-normal text-ink-muted">/mês</span>
                </p>
              </div>

              @if (hasRecurringCosts()) {
                <div
                  data-testid="simulator-recurring-costs"
                  class="space-y-2.5 border-t border-border-subtle pt-4"
                >
                  <p class="text-[13px] font-medium text-ink">Custos mensais estimados (BH)</p>
                  <ul class="space-y-2">
                    @if (formattedEstimatedMonthlyCondoFee(); as condoFee) {
                      <li class="flex items-baseline justify-between gap-3">
                        <span class="text-[13px] font-normal text-ink-muted">
                          Condomínio (est.)
                        </span>
                        <span
                          data-testid="simulator-recurring-condo"
                          class="text-[14px] font-normal text-ink tabular-nums"
                        >
                          {{ condoFee }}/mês
                        </span>
                      </li>
                    }

                    @if (formattedEstimatedMonthlyIptu(); as iptuFee) {
                      <li class="flex items-baseline justify-between gap-3">
                        <span class="text-[13px] font-normal text-ink-muted">
                          IPTU (est. 12x)
                        </span>
                        <span
                          data-testid="simulator-recurring-iptu"
                          class="text-[14px] font-normal text-ink tabular-nums"
                        >
                          {{ iptuFee }}/mês
                        </span>
                      </li>
                    }

                    <li class="flex items-baseline justify-between gap-3 pt-1">
                      <span class="text-[13px] font-medium text-ink">
                        Custo mensal total estimado
                      </span>
                      <span
                        data-testid="simulator-total-monthly-housing-cost"
                        class="text-[14px] font-semibold text-brand tabular-nums"
                      >
                        {{ formattedTotalMonthlyHousingCost() }}/mês
                      </span>
                    </li>
                  </ul>
                  @if (item().custosMensaisEstimados?.observacaoFonte; as costNote) {
                    <p class="text-[12px] font-normal leading-[1.45] text-ink-muted">
                      {{ costNote }}
                    </p>
                  }
                </div>
              }

              <dl class="space-y-2.5 border-t border-border-subtle pt-4">
                <div class="flex items-baseline justify-between gap-3">
                  <dt class="text-[13px] font-normal text-ink-muted">
                    Entrada total (recursos + FGTS)
                  </dt>
                  <dd class="text-[14px] font-medium text-ink tabular-nums">
                    {{ formattedDownPaymentTotal() }}
                  </dd>
                </div>

                <div class="flex items-baseline justify-between gap-3">
                  <dt class="text-[13px] font-normal text-ink-muted">Valor financiado</dt>
                  <dd class="text-[14px] font-normal text-ink tabular-nums">
                    {{ formattedFinancedAmount() }}
                  </dd>
                </div>

                <div class="flex items-baseline justify-between gap-3">
                  <dt class="text-[13px] font-normal text-ink-muted">Renda familiar sugerida</dt>
                  <dd class="text-[14px] font-normal text-ink tabular-nums">
                    {{ formattedSuggestedIncome() }}
                  </dd>
                </div>
              </dl>
            </div>

            <div class="space-y-2.5">
              <a
                [href]="whatsappSimulationHref()"
                target="_blank"
                rel="noopener noreferrer"
                appM3Button
                variant="tonal"
                data-testid="simulator-whatsapp-cta"
                class="flex min-h-[46px] w-full items-center justify-center px-5 py-2.5 text-center text-[13px] leading-[1.35]"
              >
                Enviar simulação no WhatsApp
              </a>
            </div>
          </div>
        </div>

        <p
          class="mt-5 border-t border-border-subtle pt-4 text-[13px] font-normal leading-[1.5] text-ink-muted"
        >
          Simulação estimativa para planejamento inicial. Taxas, correção (INCC/IPCA) e aprovação de
          crédito variam conforme o banco e a tabela vigente.
        </p>
      }
    </section>
  `,
})
export class LaunchSimulatorComponent {
  private readonly utmService = inject(UtmService);

  readonly item = input.required<Lancamento>();

  readonly minPropertyValue = MIN_PROPERTY_VALUE;
  readonly maxPropertyValue = MAX_PROPERTY_VALUE;
  readonly propertyValueStep = PROPERTY_VALUE_STEP;
  readonly formattedMinValue = formatCurrencyBRL(MIN_PROPERTY_VALUE);
  readonly formattedMaxValue = formatCurrencyBRL(MAX_PROPERTY_VALUE);

  readonly downPaymentPresets = DOWN_PAYMENT_PRESETS;
  readonly fgtsPresets = FGTS_PRESETS;
  readonly termYearPresets = TERM_YEAR_PRESETS;

  private readonly itemSlug = computed(() => this.item().slug);

  readonly directFlow = computed<LaunchDirectFlowConfig | null>(
    () => this.item().fluxoDireto ?? null,
  );
  readonly rentalStudy = computed<LaunchRentalStudy | null>(
    () => this.item().potencialLocacao ?? null,
  );

  readonly simulatorMode = linkedSignal<string, SimulatorMode>({
    source: this.itemSlug,
    computation: () => 'direct',
  });
  readonly directPropertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.fluxoDireto?.valorPadrao ?? resolveInitialPropertyValue(currentItem),
  });
  readonly directPlanType = linkedSignal<string, DirectPlanType>({
    source: this.itemSlug,
    computation: () => 'equal',
  });
  readonly directTermMonths = linkedSignal({
    source: this.item,
    computation: (currentItem) => currentItem.fluxoDireto?.prazosMeses[0] ?? 36,
  });
  readonly directInccRate = linkedSignal<string, number>({
    source: this.itemSlug,
    computation: () => 0,
  });

  readonly rentalAcquisitionValue = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.potencialLocacao?.curtaDuracao?.valorReferenciaPadrao ?? 319000,
  });
  readonly rentalAdr = linkedSignal({
    source: this.item,
    computation: (currentItem) => currentItem.potencialLocacao?.curtaDuracao?.diariaMediaBh ?? 344,
  });
  readonly rentalOccupancyPct = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.potencialLocacao?.curtaDuracao?.ocupacaoPadraoPct ?? 56,
  });

  readonly directSinalTotal = computed(() => {
    const fluxo = this.directFlow();
    if (!fluxo) return 0;
    return Math.round(this.directPropertyValue() * (fluxo.sinalPercentual / 100));
  });

  readonly directSinalInstallment = computed(() => {
    const fluxo = this.directFlow();
    if (!fluxo || fluxo.sinalParcelas <= 0) return 0;
    return Math.round(this.directSinalTotal() / fluxo.sinalParcelas);
  });

  readonly directMonthlyBase = computed(() => {
    const fluxo = this.directFlow();
    const months = this.directTermMonths();
    if (!fluxo || months <= 0) return 0;
    const price = this.directPropertyValue();
    const ratio =
      this.directPlanType() === 'equal'
        ? (100 - fluxo.sinalPercentual) / 100
        : fluxo.planoHibridoMensalPercentual / 100;
    return (price * ratio) / months;
  });

  readonly directAnnualBalloon = computed(() => {
    const fluxo = this.directFlow();
    if (!fluxo || this.directPlanType() !== 'hybrid') return 0;
    return Math.round(this.directPropertyValue() * (fluxo.planoHibridoAnualPercentual / 100));
  });

  readonly directKeysBalloon = computed(() => {
    const fluxo = this.directFlow();
    if (!fluxo || this.directPlanType() !== 'hybrid') return 0;
    return Math.round(this.directPropertyValue() * (fluxo.planoHibridoChavesPercentual / 100));
  });

  readonly directProjectedTotal = computed(() => {
    const fluxo = this.directFlow();
    if (!fluxo) return 0;
    const rate = this.directInccRate();
    const price = this.directPropertyValue();
    if (rate <= 0) {
      return price;
    }

    const months = this.directTermMonths();
    const monthlyBase = this.directMonthlyBase();
    const factorAt = (month: number) => Math.pow(1 + rate, month / 12);

    let total = price * (fluxo.sinalPercentual / 100);
    for (let t = 1; t <= months; t += 1) {
      total += monthlyBase * factorAt(t);
    }

    if (this.directPlanType() === 'hybrid') {
      const annual = price * (fluxo.planoHibridoAnualPercentual / 100);
      for (const month of fluxo.planoHibridoAnuaisMeses) {
        total += annual * factorAt(month);
      }
      const keys = price * (fluxo.planoHibridoChavesPercentual / 100);
      total += keys * factorAt(months);
    }

    return Math.round(total);
  });

  readonly formattedDirectValue = computed(() => formatCurrencyBRL(this.directPropertyValue()));
  readonly formattedDirectMin = computed(() =>
    formatCurrencyBRL(this.directFlow()?.valorMinimo ?? 280000),
  );
  readonly formattedDirectMax = computed(() =>
    formatCurrencyBRL(this.directFlow()?.valorMaximo ?? 420000),
  );
  readonly formattedDirectMonthlyBase = computed(() =>
    formatCurrencyBRL(Math.round(this.directMonthlyBase())),
  );
  readonly formattedDirectSinalInstallment = computed(() =>
    formatCurrencyBRL(this.directSinalInstallment()),
  );
  readonly formattedDirectAnnualBalloon = computed(() =>
    formatCurrencyBRL(this.directAnnualBalloon()),
  );
  readonly formattedDirectKeysBalloon = computed(() => formatCurrencyBRL(this.directKeysBalloon()));
  readonly formattedDirectTotal = computed(() => formatCurrencyBRL(this.directProjectedTotal()));

  readonly directTermSummary = computed(() => {
    const prazos = this.directFlow()?.prazosMeses ?? [];
    if (prazos.length === 0) return '';
    if (prazos.length === 1) return `${prazos[0]} meses`;
    if (prazos.length === 2) return `${prazos[0]} ou ${prazos[1]} meses`;
    const head = prazos.slice(0, -1).join(', ');
    return `${head} ou ${prazos[prazos.length - 1]} meses`;
  });

  readonly whatsappDirectFlowHref = computed(() => {
    const currentItem = this.item();
    const sinalParcelas = this.directFlow()?.sinalParcelas ?? 1;
    const planLabel =
      this.directPlanType() === 'equal'
        ? 'mensais iguais (70%)'
        : 'mensais (40%) + 2 anuais + chaves';
    const inccLabel = this.directInccRate() > 0 ? 'INCC simulado 5% a.a.' : 'valores nominais';
    const message =
      `Oi! Simulei o fluxo direto do ${currentItem.nome} (${currentItem.bairro}): ` +
      `referência de ${this.formattedDirectValue()}, sinal em ${sinalParcelas}× de ${this.formattedDirectSinalInstallment()}, ` +
      `plano ${planLabel} em ${this.directTermMonths()} meses (${this.formattedDirectMonthlyBase()}/mês, ${inccLabel}). ` +
      `Gostaria de conferir a tabela oficial de pré-lançamento a preço de custo.`;
    return this.utmService.buildWhatsAppUrl(message);
  });

  readonly estimatedMonthlyCondoFee = computed(() => {
    const value = this.item().custosMensaisEstimados?.condominioMensal;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  });

  readonly estimatedMonthlyIptu = computed(() => {
    const value = this.item().custosMensaisEstimados?.iptuMensal;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  });

  readonly totalMonthlyRecurringCosts = computed(
    () => this.estimatedMonthlyCondoFee() + this.estimatedMonthlyIptu(),
  );

  readonly hasRecurringCosts = computed(() => this.totalMonthlyRecurringCosts() > 0);

  readonly formattedEstimatedMonthlyCondoFee = computed<string | null>(() => {
    const fee = this.estimatedMonthlyCondoFee();
    return fee > 0 ? formatCurrencyBRL(fee) : null;
  });

  readonly formattedEstimatedMonthlyIptu = computed<string | null>(() => {
    const iptu = this.estimatedMonthlyIptu();
    return iptu > 0 ? formatCurrencyBRL(iptu) : null;
  });

  readonly rentalNightsPerMonth = computed(() => {
    const days = this.rentalStudy()?.curtaDuracao?.diasPorMes ?? 30.4;
    return days * (this.rentalOccupancyPct() / 100);
  });

  readonly rentalMonthlyGross = computed(() => this.rentalAdr() * this.rentalNightsPerMonth());

  readonly rentalMonthlyVariableOpex = computed(() => {
    const opexPct = this.rentalStudy()?.curtaDuracao?.opexPadraoPct ?? 30;
    const totalOpexBudget = this.rentalMonthlyGross() * (opexPct / 100);
    return Math.max(0, totalOpexBudget - this.totalMonthlyRecurringCosts());
  });

  readonly rentalMonthlyTotalExpenses = computed(
    () => this.rentalMonthlyVariableOpex() + this.totalMonthlyRecurringCosts(),
  );

  readonly rentalMonthlyNet = computed(() =>
    Math.max(0, this.rentalMonthlyGross() - this.rentalMonthlyTotalExpenses()),
  );

  readonly rentalAnnualYieldPct = computed(() => {
    const acquisition = this.rentalAcquisitionValue();
    if (acquisition <= 0) return 0;
    return ((12 * this.rentalMonthlyNet()) / acquisition) * 100;
  });

  readonly formattedRentalMonthlyNet = computed(() =>
    formatCurrencyBRL(Math.round(this.rentalMonthlyNet())),
  );
  readonly formattedRentalMonthlyGross = computed(() =>
    formatCurrencyBRL(Math.round(this.rentalMonthlyGross())),
  );
  readonly formattedRentalMonthlyVariableOpex = computed(() =>
    formatCurrencyBRL(Math.round(this.rentalMonthlyVariableOpex())),
  );
  readonly formattedRentalNights = computed(() =>
    formatDecimalPtBr(this.rentalNightsPerMonth(), 1),
  );
  readonly formattedRentalYieldPct = computed(
    () => `${formatDecimalPtBr(this.rentalAnnualYieldPct(), 1)}%`,
  );

  readonly whatsappRentalHref = computed(() => {
    const currentItem = this.item();
    const message =
      `Oi! Vi o estudo de locação do ${currentItem.nome} (${currentItem.bairro}): ` +
      `cenário short-stay com diária de ${formatCurrencyBRL(this.rentalAdr())}, ocupação de ${this.rentalOccupancyPct()}% ` +
      `e receita líquida estimada de ${this.formattedRentalMonthlyNet()}/mês (${this.formattedRentalYieldPct()} a.a.). ` +
      `Gostaria de receber os detalhes completos e a convenção prevista.`;
    return this.utmService.buildWhatsAppUrl(message);
  });

  readonly propertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) => resolveInitialPropertyValue(currentItem),
  });
  readonly downPaymentPercent = linkedSignal({
    source: this.itemSlug,
    computation: () => 20,
  });
  readonly fgtsAmount = linkedSignal({
    source: this.itemSlug,
    computation: () => 0,
  });
  readonly termYears = linkedSignal({
    source: this.itemSlug,
    computation: () => 30,
  });

  readonly propertyValueHint = computed(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && Number.isFinite(price) && price > 0
      ? 'Baseado no valor inicial do lançamento'
      : 'Valor de referência ajustável';
  });

  readonly cashDownPayment = computed(() =>
    Math.round(this.propertyValue() * (this.downPaymentPercent() / 100)),
  );

  readonly maxFgts = computed(() => {
    const maxTotalEntry = Math.round(this.propertyValue() * MAX_ENTRY_RATIO);
    return Math.max(0, maxTotalEntry - this.cashDownPayment());
  });

  readonly clampedFgts = computed(() => Math.min(Math.max(0, this.fgtsAmount()), this.maxFgts()));

  readonly downPaymentTotal = computed(() => this.cashDownPayment() + this.clampedFgts());

  readonly financedAmount = computed(() =>
    Math.max(0, this.propertyValue() - this.downPaymentTotal()),
  );

  readonly estimatedMonthlyPayment = computed(() => {
    const principal = this.financedAmount();
    const months = this.termYears() * 12;
    if (principal <= 0 || months <= 0) {
      return 0;
    }
    const factor = Math.pow(1 + MONTHLY_INTEREST_RATE, months);
    return (principal * (MONTHLY_INTEREST_RATE * factor)) / (factor - 1);
  });

  readonly suggestedFamilyIncome = computed(() =>
    Math.round(this.estimatedMonthlyPayment() * 3.33),
  );

  readonly totalMonthlyHousingCost = computed(
    () => Math.round(this.estimatedMonthlyPayment()) + this.totalMonthlyRecurringCosts(),
  );

  readonly formattedPropertyValue = computed(() => formatCurrencyBRL(this.propertyValue()));
  readonly formattedCashDownPayment = computed(() => formatCurrencyBRL(this.cashDownPayment()));
  readonly formattedFgts = computed(() => formatCurrencyBRL(this.clampedFgts()));
  readonly formattedDownPaymentTotal = computed(() => formatCurrencyBRL(this.downPaymentTotal()));
  readonly formattedFinancedAmount = computed(() => formatCurrencyBRL(this.financedAmount()));
  readonly formattedMonthlyPayment = computed(() =>
    formatCurrencyBRL(Math.round(this.estimatedMonthlyPayment())),
  );
  readonly formattedTotalMonthlyHousingCost = computed(() =>
    formatCurrencyBRL(this.totalMonthlyHousingCost()),
  );
  readonly formattedSuggestedIncome = computed(() =>
    formatCurrencyBRL(this.suggestedFamilyIncome()),
  );

  readonly whatsappSimulationHref = computed(() => {
    const currentItem = this.item();
    const fgts = this.clampedFgts();
    const entryDetails =
      fgts > 0
        ? `${this.formattedDownPaymentTotal()} (incluindo ${this.formattedFgts()} de FGTS)`
        : this.formattedDownPaymentTotal();
    const recurringDetails = this.hasRecurringCosts()
      ? `, condomínio est. ${this.formattedEstimatedMonthlyCondoFee() ?? 'sob consulta'}/mês, ` +
        `IPTU est. ${this.formattedEstimatedMonthlyIptu() ?? 'sob consulta'}/mês ` +
        `(custo mensal total estimado de ${this.formattedTotalMonthlyHousingCost()}/mês)`
      : '';
    const message =
      `Oi! Fiz uma simulação para o ${currentItem.nome} (${currentItem.bairro}): ` +
      `imóvel de ${this.formattedPropertyValue()}, entrada de ${entryDetails}, ` +
      `prazo de ${this.termYears()} anos e parcela estimada de ${this.formattedMonthlyPayment()}/mês${recurringDetails}. ` +
      `Gostaria de conferir a tabela atualizada e as condições de financiamento.`;
    return this.utmService.buildWhatsAppUrl(message);
  });

  onPropertyValueInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;
    const parsed = Number(inputEl.value);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(MAX_PROPERTY_VALUE, Math.max(MIN_PROPERTY_VALUE, parsed));
    this.propertyValue.set(clamped);
  }

  selectDownPaymentPercent(percent: number): void {
    this.downPaymentPercent.set(percent);
  }

  selectFgtsAmount(amount: number): void {
    this.fgtsAmount.set(Math.min(Math.max(0, amount), this.maxFgts()));
  }

  selectTermYears(years: number): void {
    this.termYears.set(years);
  }

  setSimulatorMode(mode: SimulatorMode): void {
    this.simulatorMode.set(mode);
  }

  onDirectValueInput(event: Event): void {
    const fluxo = this.directFlow();
    const inputEl = event.target as HTMLInputElement | null;
    if (!fluxo || !inputEl) return;
    const parsed = Number(inputEl.value);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(fluxo.valorMaximo, Math.max(fluxo.valorMinimo, parsed));
    this.directPropertyValue.set(clamped);
  }

  selectDirectPlan(plan: DirectPlanType): void {
    this.directPlanType.set(plan);
  }

  selectDirectTermMonths(months: number): void {
    this.directTermMonths.set(months);
  }

  selectDirectInccRate(rate: number): void {
    this.directInccRate.set(rate);
  }

  selectRentalAcquisitionValue(value: number): void {
    this.rentalAcquisitionValue.set(value);
  }

  selectRentalAdr(adr: number): void {
    this.rentalAdr.set(adr);
  }

  selectRentalOccupancy(occupancyPct: number): void {
    this.rentalOccupancyPct.set(occupancyPct);
  }

  formatCurrency(value: number): string {
    return formatCurrencyBRL(value);
  }

  formatCompactPrice(value: number): string {
    return formatCompactThousandBRL(value);
  }
}
