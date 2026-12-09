import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import {
  LiveAnnouncerService,
  UtmService,
  formatCurrencyBRL,
  type Lancamento,
  type LaunchRentalStudy,
} from '../../core';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import {
  calculateShortStayRental,
  formatCompactThousandBRL,
  formatDecimalPtBr,
  formatShortStayRentalAnnouncement,
} from './launch-simulator.calculations';

@Component({
  selector: 'app-launch-rental-yield-simulator',
  imports: [M3ButtonDirective, M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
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
          @for (option of rental().longaDuracao; track option.configuracao) {
            <div class="space-y-1">
              <dt class="text-[13px] font-normal text-ink-muted">
                {{ option.configuracao }}
              </dt>
              <dd class="text-[16px] font-semibold text-ink tabular-nums">
                {{ formatCurrency(option.mensalBruto) }}/mês
              </dd>
              <dd class="text-[12px] font-normal text-ink-muted tabular-nums">
                {{ formatCurrency(option.anualBruto) }}/ano
                @if (option.detalhe) {
                  <span> · {{ option.detalhe }}</span>
                }
              </dd>
            </div>
          }
        </dl>
      </div>

      @if (rental().curtaDuracao; as shortStay) {
        <div class="grid gap-6 lg:grid-cols-12 lg:gap-8">
          <div class="space-y-5 lg:col-span-7">
            <div class="space-y-1">
              <h3
                class="font-display text-[1.125rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink"
              >
                Curta duração (Short-stay)
              </h3>
              <p class="text-[13px] font-normal text-ink-muted tabular-nums">
                Base BH ({{ shortStay.fonteMercado }}): {{ shortStay.anunciosAtivosBh }} anúncios
                ativos (+{{ shortStay.crescimentoOfertaAnualPct }}% a.a.) · diária média
                {{ formatCurrency(shortStay.diariaMediaBh) }} · ocupação de referência
                {{ shortStay.ocupacaoBaseBhPct }}%.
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
              <div role="group" aria-label="Diária média estimada" class="flex flex-wrap gap-2">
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
                  <dt class="text-[13px] font-normal text-ink-muted">Noites ocupadas / mês</dt>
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

                <div class="flex items-baseline justify-between gap-3">
                  <dt class="text-[13px] font-normal text-ink-muted">
                    Despesas operacionais (OpEx)
                  </dt>
                  <dd class="text-[14px] font-normal text-ink tabular-nums">
                    {{ shortStay.opexPadraoPct }}%
                  </dd>
                </div>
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
        {{ rental().avisoConformidade }}
      </p>
    </div>
  `,
})
export class LaunchRentalYieldSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly rental = input.required<LaunchRentalStudy>();

  readonly rentalAcquisitionValue = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.potencialLocacao?.curtaDuracao?.valorReferenciaPadrao ?? 319_000,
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

  readonly result = computed(() => {
    const shortStay = this.rental().curtaDuracao;
    return calculateShortStayRental({
      acquisitionValue: this.rentalAcquisitionValue(),
      adr: this.rentalAdr(),
      occupancyPct: this.rentalOccupancyPct(),
      opexPct: shortStay?.opexPadraoPct ?? 30,
      daysPerMonth: shortStay?.diasPorMes ?? 30.4,
    });
  });

  readonly formattedRentalMonthlyNet = computed(() =>
    formatCurrencyBRL(Math.round(this.result().monthlyNet)),
  );
  readonly formattedRentalMonthlyGross = computed(() =>
    formatCurrencyBRL(Math.round(this.result().monthlyGross)),
  );
  readonly formattedRentalNights = computed(() =>
    formatDecimalPtBr(this.result().nightsPerMonth, 1),
  );
  readonly formattedRentalYieldPct = computed(
    () => `${formatDecimalPtBr(this.result().annualYieldPct, 1)}%`,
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

  selectRentalAcquisitionValue(value: number): void {
    this.rentalAcquisitionValue.set(value);
    this.liveAnnouncer.announce(formatShortStayRentalAnnouncement(this.result()));
  }

  selectRentalAdr(adr: number): void {
    this.rentalAdr.set(adr);
    this.liveAnnouncer.announce(formatShortStayRentalAnnouncement(this.result()));
  }

  selectRentalOccupancy(occupancyPct: number): void {
    this.rentalOccupancyPct.set(occupancyPct);
    this.liveAnnouncer.announce(formatShortStayRentalAnnouncement(this.result()));
  }

  formatCurrency(value: number): string {
    return formatCurrencyBRL(value);
  }

  formatCompactPrice(value: number): string {
    return formatCompactThousandBRL(value);
  }
}
