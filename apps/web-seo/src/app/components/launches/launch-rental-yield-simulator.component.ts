import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import {
  LiveAnnouncerService,
  UtmService,
  formatCurrencyBRL,
  type Lancamento,
  type LaunchRentalStudy,
} from '../../core';
import {
  M3ButtonDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import {
  calculateShortStayRental,
  formatCompactThousandBRL,
  formatDecimalPtBr,
  formatShortStayRentalAnnouncement,
} from './launch-simulator.calculations';
import { GlossaryTermComponent } from './glossary-term.component';
import { extractGlossaryTermsFromText } from './launch-simulator.glossary';

@Component({
  selector: 'app-launch-rental-yield-simulator',
  imports: [M3ButtonDirective, M3GroupDirective, M3GroupItemDirective, GlossaryTermComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-rental-yield-simulator.component.html',
})
export class LaunchRentalYieldSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly rental = input.required<LaunchRentalStudy>();

  readonly rentalAcquisitionValue = model.required<number>();
  readonly rentalAdr = model.required<number>();
  readonly rentalOccupancyPct = model.required<number>();

  readonly result = computed(() => {
    const shortStay = this.rental().curtaDuracao;
    const monthlyCosts = this.item().custosMensaisEstimados;
    return calculateShortStayRental({
      acquisitionValue: this.rentalAcquisitionValue(),
      adr: this.rentalAdr(),
      occupancyPct: this.rentalOccupancyPct(),
      opexPct: shortStay?.opexPadraoPct ?? 30,
      daysPerMonth: shortStay?.diasPorMes ?? 30.4,
      monthlyCondoFee: monthlyCosts?.condominioMensal,
      monthlyIptu: monthlyCosts?.iptuMensal,
    });
  });

  readonly formattedRentalMonthlyNet = computed(() =>
    formatCurrencyBRL(Math.round(this.result().monthlyNet)),
  );
  readonly formattedRentalMonthlyGross = computed(() =>
    formatCurrencyBRL(Math.round(this.result().monthlyGross)),
  );
  readonly formattedRentalVariableOpex = computed(() =>
    formatCurrencyBRL(Math.round(this.result().monthlyVariableOpex)),
  );
  readonly formattedRentalCondoFee = computed(() => {
    const fee = this.result().monthlyCondoFee;
    return fee > 0 ? formatCurrencyBRL(fee) : null;
  });
  readonly formattedRentalIptu = computed(() => {
    const iptu = this.result().monthlyIptu;
    return iptu > 0 ? formatCurrencyBRL(iptu) : null;
  });
  readonly hasRecurringCosts = computed(
    () => this.result().monthlyCondoFee > 0 || this.result().monthlyIptu > 0,
  );
  readonly formattedRentalNights = computed(() =>
    formatDecimalPtBr(this.result().nightsPerMonth, 1),
  );
  readonly formattedRentalYieldPct = computed(
    () => `${formatDecimalPtBr(this.result().annualYieldPct, 1)}%`,
  );
  readonly complianceGlossaryTerms = computed(() =>
    extractGlossaryTermsFromText(this.rental().avisoConformidade),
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
