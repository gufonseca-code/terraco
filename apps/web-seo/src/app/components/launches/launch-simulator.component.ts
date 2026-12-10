import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import {
  LiveAnnouncerService,
  type Lancamento,
  type LaunchDirectFlowConfig,
  type LaunchRentalStudy,
} from '../../core';
import { M3GroupDirective, M3GroupItemDirective } from '../shared/m3-tactile.directives';
import { NonFocusableTabPanelDirective } from '../shared/non-focusable-tab-panel.directive';
import { LaunchBankFinancingSimulatorComponent } from './launch-bank-financing-simulator.component';
import { LaunchDirectFlowSimulatorComponent } from './launch-direct-flow-simulator.component';
import { LaunchRentalYieldSimulatorComponent } from './launch-rental-yield-simulator.component';
import {
  calculateBankFinancing,
  calculateDirectFlow,
  calculateShortStayRental,
  clampPropertyValue,
  formatBankFinancingAnnouncement,
  formatDirectFlowAnnouncement,
  formatDirectTermSummary,
  formatPercentPtBr,
  formatShortStayRentalAnnouncement,
  resolveDirectPlanConfig,
  resolveInitialPropertyValue,
  type KeysBalanceHandoff,
  type SimulatorMode,
} from './launch-simulator.calculations';

@Component({
  selector: 'app-launch-simulator',
  imports: [
    Tabs,
    TabList,
    Tab,
    TabPanel,
    TabContent,
    M3GroupDirective,
    M3GroupItemDirective,
    NonFocusableTabPanelDirective,
    LaunchDirectFlowSimulatorComponent,
    LaunchRentalYieldSimulatorComponent,
    LaunchBankFinancingSimulatorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-simulator.component.html',
})
export class LaunchSimulatorComponent {
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly injector = inject(Injector);
  private readonly bankFinancingSimulator = viewChild(LaunchBankFinancingSimulatorComponent);

  readonly item = input.required<Lancamento>();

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

  readonly directTermSummary = computed(() =>
    formatDirectTermSummary(this.directFlow()?.prazosMeses ?? []),
  );

  readonly propertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) => resolveInitialPropertyValue(currentItem.precoAPartirDe),
  });
  readonly downPaymentPercent = linkedSignal({
    source: this.itemSlug,
    computation: () => 20,
  });
  readonly handoffDownPaymentPercent = linkedSignal<string, number | null>({
    source: this.itemSlug,
    computation: () => null,
  });
  readonly fgtsAmount = linkedSignal({
    source: this.itemSlug,
    computation: () => 0,
  });
  readonly termYears = linkedSignal({
    source: this.itemSlug,
    computation: () => 30,
  });

  private readonly bankFinancing = computed(() =>
    calculateBankFinancing({
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fgtsAmount: this.fgtsAmount(),
      termYears: this.termYears(),
    }),
  );

  readonly cashDownPayment = computed(() => this.bankFinancing().cashDownPayment);
  readonly financedAmount = computed(() => this.bankFinancing().financedAmount);
  readonly estimatedMonthlyPayment = computed(() => this.bankFinancing().estimatedMonthlyPayment);

  setSimulatorMode(mode: SimulatorMode): void {
    this.simulatorMode.set(mode);
    if (mode === 'financing') {
      this.liveAnnouncer.announce(
        `Modo financiamento bancário. ${formatBankFinancingAnnouncement(this.bankFinancing())}`,
      );
      return;
    }

    if (mode === 'rental' && this.rentalStudy()) {
      const shortStay = this.rentalStudy()?.curtaDuracao;
      if (shortStay) {
        const result = calculateShortStayRental({
          acquisitionValue: shortStay.valorReferenciaPadrao ?? 319_000,
          adr: shortStay.diariaMediaBh ?? 344,
          occupancyPct: shortStay.ocupacaoPadraoPct ?? 56,
          opexPct: shortStay.opexPadraoPct ?? 30,
          daysPerMonth: shortStay.diasPorMes ?? 30.4,
        });
        this.liveAnnouncer.announce(
          `Modo locação e renda. ${formatShortStayRentalAnnouncement(result)}`,
        );
      } else {
        this.liveAnnouncer.announce('Modo locação e renda selecionado.');
      }
      return;
    }

    const fluxo = this.directFlow();
    if (fluxo) {
      const termMonths = fluxo.prazosMeses[0] ?? 36;
      const { defaultPlan } = resolveDirectPlanConfig(fluxo);
      const result = calculateDirectFlow({
        propertyValue: fluxo.valorPadrao ?? resolveInitialPropertyValue(this.item().precoAPartirDe),
        planType: defaultPlan,
        termMonths,
        inccRate: 0,
        config: fluxo,
      });
      this.liveAnnouncer.announce(
        `Modo fluxo direto. ${formatDirectFlowAnnouncement(result, termMonths, 0)}`,
      );
    }
  }

  onKeysBalanceHandoff(event: KeysBalanceHandoff): void {
    const clampedValue = clampPropertyValue(event.propertyValue);
    const clampedDownPayment = Math.min(100, Math.max(0, event.downPaymentPercent));
    this.propertyValue.set(clampedValue);
    this.downPaymentPercent.set(clampedDownPayment);
    this.handoffDownPaymentPercent.set(clampedDownPayment);
    this.fgtsAmount.set(0);
    this.simulatorMode.set('financing');
    this.liveAnnouncer.announce(
      `Saldo das chaves transferido para financiamento bancário com ${formatPercentPtBr(clampedDownPayment)} pago na obra. ${formatBankFinancingAnnouncement(this.bankFinancing())}`,
    );
    afterNextRender(
      () => {
        this.bankFinancingSimulator()?.focusHandoffNotice();
      },
      { injector: this.injector },
    );
  }

  onSimulatorTabChange(value: string | undefined): void {
    if (
      (value === 'direct' || value === 'financing' || value === 'rental') &&
      value !== this.simulatorMode()
    ) {
      this.setSimulatorMode(value);
    }
  }
}
