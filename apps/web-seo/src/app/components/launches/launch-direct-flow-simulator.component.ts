import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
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
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  buildDirectFlowWhatsAppMessage,
  calculateDirectFlow,
  calculateInccFactor,
  formatDirectDefaultValueHint,
  formatDirectEqualPlanLabel,
  formatDirectFlowAnnouncement,
  formatDirectHybridPlanLabel,
  formatDirectInccRateLabel,
  formatDirectIntermediateRowLabel,
  formatPercentPtBr,
  getDirectBalancePercent,
  getPreKeysEquityPercent,
  resolveDirectPlanConfig,
  resolveInitialPropertyValue,
  type DirectPlanType,
  type KeysBalanceHandoff,
} from './launch-simulator.calculations';
import { GlossaryTermComponent } from './glossary-term.component';
import { extractGlossaryTermsFromText } from './launch-simulator.glossary';
import { SimulatorPriceControlComponent } from './simulator-price-control.component';

@Component({
  selector: 'app-launch-direct-flow-simulator',
  imports: [
    M3ButtonDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    TerracoIconComponent,
    SimulatorPriceControlComponent,
    GlossaryTermComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-direct-flow-simulator.component.html',
})
export class LaunchDirectFlowSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly fluxo = input.required<LaunchDirectFlowConfig>();
  readonly keysBalanceHandoff = output<KeysBalanceHandoff>();

  private readonly itemSlug = computed(() => this.item().slug);

  readonly directPropertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.fluxoDireto?.valorPadrao ??
      resolveInitialPropertyValue(currentItem.precoAPartirDe),
  });
  readonly resolvedPlanConfig = computed(() => resolveDirectPlanConfig(this.fluxo()));
  readonly availablePlans = computed(() => this.resolvedPlanConfig().availablePlans);
  readonly hasMultiplePlans = computed(() => this.availablePlans().length > 1);
  readonly directPlanType = linkedSignal<LaunchDirectFlowConfig, DirectPlanType>({
    source: this.fluxo,
    computation: (config) => resolveDirectPlanConfig(config).defaultPlan,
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
    formatCurrencyBRL(this.result().projectedKeysBalloon),
  );
  readonly formattedDirectTotal = computed(() => formatCurrencyBRL(this.result().projectedTotal));
  readonly defaultValueHint = computed(() => formatDirectDefaultValueHint(this.fluxo()));
  readonly balancePercentLabel = computed(() =>
    formatPercentPtBr(getDirectBalancePercent(this.fluxo())),
  );
  readonly equalPlanLabel = computed(() => formatDirectEqualPlanLabel(this.fluxo()));
  readonly hybridPlanLabel = computed(() => formatDirectHybridPlanLabel(this.fluxo()));
  readonly activePlanLabel = computed(() =>
    this.directPlanType() === 'equal' ? this.equalPlanLabel() : this.hybridPlanLabel(),
  );
  readonly inccRateLabel = computed(() =>
    formatDirectInccRateLabel(this.fluxo().inccSimuladoAnual),
  );
  readonly intermediateCount = computed(() => this.fluxo().planoHibridoAnuaisMeses.length);
  readonly intermediateRowLabel = computed(() =>
    formatDirectIntermediateRowLabel(this.fluxo().planoHibridoAnuaisMeses),
  );
  readonly complianceGlossaryTerms = computed(() =>
    extractGlossaryTermsFromText(this.fluxo().observacao),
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

  onDirectPriceDebouncedChange(): void {
    this.liveAnnouncer.announceDebounced(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  onDirectPriceImmediateChange(): void {
    this.liveAnnouncer.announce(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  selectDirectPlan(plan: DirectPlanType): void {
    if (!this.availablePlans().includes(plan)) {
      return;
    }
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

  handoffKeysBalance(): void {
    if (this.directPlanType() !== 'hybrid' || this.result().keysBalloon <= 0) {
      return;
    }
    const nominalPropertyValue = this.directPropertyValue();
    const inccRate = this.directInccRate();
    const termMonths = this.directTermMonths();
    const adjustedPropertyValue =
      inccRate > 0
        ? Math.round(nominalPropertyValue * calculateInccFactor(inccRate, termMonths))
        : nominalPropertyValue;

    this.keysBalanceHandoff.emit({
      propertyValue: adjustedPropertyValue,
      nominalPropertyValue,
      downPaymentPercent: getPreKeysEquityPercent(this.fluxo()),
      inccRate,
      termMonths,
    });
  }
}
