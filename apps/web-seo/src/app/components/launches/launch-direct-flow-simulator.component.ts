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
  type LaunchDirectFlowConfig,
} from '../../core';
import {
  M3ButtonDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import {
  buildDirectFlowWhatsAppMessage,
  calculateDirectFlow,
  calculateSliderProgressPercent,
  clampPropertyValue,
  formatDirectDefaultValueHint,
  formatDirectEqualPlanLabel,
  formatDirectFlowAnnouncement,
  formatDirectHybridPlanLabel,
  formatDirectInccRateLabel,
  formatDirectIntermediateRowLabel,
  formatPercentPtBr,
  getDirectBalancePercent,
  resolveInitialPropertyValue,
  type DirectPlanType,
} from './launch-simulator.calculations';
import { SIMULATOR_RANGE_STYLES } from './launch-simulator.styles';

@Component({
  selector: 'app-launch-direct-flow-simulator',
  imports: [M3ButtonDirective, M3GroupDirective, M3GroupItemDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  styles: [SIMULATOR_RANGE_STYLES],
  templateUrl: './launch-direct-flow-simulator.component.html',
})
export class LaunchDirectFlowSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly fluxo = input.required<LaunchDirectFlowConfig>();

  private readonly itemSlug = computed(() => this.item().slug);

  readonly directPropertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.fluxoDireto?.valorPadrao ??
      resolveInitialPropertyValue(currentItem.precoAPartirDe),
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

  readonly result = computed(() =>
    calculateDirectFlow({
      propertyValue: this.directPropertyValue(),
      planType: this.directPlanType(),
      termMonths: this.directTermMonths(),
      inccRate: this.directInccRate(),
      config: this.fluxo(),
    }),
  );

  readonly formattedDirectValue = computed(() => formatCurrencyBRL(this.directPropertyValue()));
  readonly directValueProgress = computed(() => {
    const config = this.fluxo();
    return `${calculateSliderProgressPercent(
      this.directPropertyValue(),
      config.valorMinimo,
      config.valorMaximo,
    )}%`;
  });
  readonly formattedDirectMin = computed(() => formatCurrencyBRL(this.fluxo().valorMinimo));
  readonly formattedDirectMax = computed(() => formatCurrencyBRL(this.fluxo().valorMaximo));
  readonly formattedDirectMonthlyBase = computed(() =>
    formatCurrencyBRL(Math.round(this.result().monthlyBase)),
  );
  readonly formattedDirectSinalInstallment = computed(() =>
    formatCurrencyBRL(this.result().sinalInstallment),
  );
  readonly formattedDirectAnnualBalloon = computed(() =>
    formatCurrencyBRL(this.result().annualBalloon),
  );
  readonly formattedDirectKeysBalloon = computed(() =>
    formatCurrencyBRL(this.result().keysBalloon),
  );
  readonly formattedDirectTotal = computed(() => formatCurrencyBRL(this.result().projectedTotal));
  readonly defaultValueHint = computed(() => formatDirectDefaultValueHint(this.fluxo()));
  readonly balancePercentLabel = computed(() =>
    formatPercentPtBr(getDirectBalancePercent(this.fluxo())),
  );
  readonly equalPlanLabel = computed(() => formatDirectEqualPlanLabel(this.fluxo()));
  readonly hybridPlanLabel = computed(() => formatDirectHybridPlanLabel(this.fluxo()));
  readonly inccRateLabel = computed(() =>
    formatDirectInccRateLabel(this.fluxo().inccSimuladoAnual),
  );
  readonly intermediateCount = computed(() => this.fluxo().planoHibridoAnuaisMeses.length);
  readonly intermediateRowLabel = computed(() =>
    formatDirectIntermediateRowLabel(this.fluxo().planoHibridoAnuaisMeses),
  );

  readonly whatsappDirectFlowHref = computed(() => {
    const message = buildDirectFlowWhatsAppMessage({
      item: this.item(),
      config: this.fluxo(),
      planType: this.directPlanType(),
      termMonths: this.directTermMonths(),
      inccRate: this.directInccRate(),
      formattedValue: this.formattedDirectValue(),
      formattedSinalInstallment: this.formattedDirectSinalInstallment(),
      formattedMonthlyBase: this.formattedDirectMonthlyBase(),
    });
    return this.utmService.buildWhatsAppUrl(message);
  });

  onDirectValueInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;
    const parsed = Number(inputEl.value);
    if (!Number.isFinite(parsed)) return;
    const config = this.fluxo();
    this.directPropertyValue.set(
      clampPropertyValue(parsed, config.valorMinimo, config.valorMaximo),
    );
    this.liveAnnouncer.announceDebounced(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  selectDirectPlan(plan: DirectPlanType): void {
    this.directPlanType.set(plan);
    this.liveAnnouncer.announce(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  selectDirectTermMonths(months: number): void {
    this.directTermMonths.set(months);
    this.liveAnnouncer.announce(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  selectDirectInccRate(rate: number): void {
    this.directInccRate.set(rate);
    this.liveAnnouncer.announce(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }
}
