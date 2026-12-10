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
  MAX_PROPERTY_VALUE,
  MIN_PROPERTY_VALUE,
  calculateBankFinancing,
  calculateDirectFlow,
  calculateShortStayRental,
  clampPropertyValue,
  formatBankFinancingAnnouncement,
  formatDirectFlowAnnouncement,
  formatDirectInccRateLabel,
  formatDirectTermSummary,
  formatPercentPtBr,
  formatShortStayRentalAnnouncement,
  resolveDirectPlanConfig,
  resolveInitialPropertyValue,
  type DirectPlanType,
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

  readonly directPropertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.fluxoDireto?.valorPadrao ??
      resolveInitialPropertyValue(currentItem.precoAPartirDe),
  });
  readonly directPlanType = linkedSignal<Lancamento, DirectPlanType>({
    source: this.item,
    computation: (currentItem) => resolveDirectPlanConfig(currentItem.fluxoDireto).defaultPlan,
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

  readonly propertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) => resolveInitialPropertyValue(currentItem.precoAPartirDe),
  });
  private readonly lastSyncedDirectPrice = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.fluxoDireto?.valorPadrao ??
      resolveInitialPropertyValue(currentItem.precoAPartirDe),
  });
  private readonly lastSyncedBankPrice = linkedSignal({
    source: this.item,
    computation: (currentItem) => resolveInitialPropertyValue(currentItem.precoAPartirDe),
  });
  readonly downPaymentPercent = linkedSignal({
    source: this.itemSlug,
    computation: () => 20,
  });
  readonly handoffContext = linkedSignal<string, KeysBalanceHandoff | null>({
    source: this.itemSlug,
    computation: () => null,
  });
  readonly handoffDownPaymentPercent = computed(
    () => this.handoffContext()?.downPaymentPercent ?? null,
  );
  readonly bankMaxPropertyValue = computed(() =>
    Math.max(MAX_PROPERTY_VALUE, this.propertyValue()),
  );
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
    if (mode === 'financing') {
      const currentDirectPrice = this.directPropertyValue();
      if (currentDirectPrice !== this.lastSyncedDirectPrice()) {
        const clampedBankPrice = clampPropertyValue(
          currentDirectPrice,
          MIN_PROPERTY_VALUE,
          Math.max(MAX_PROPERTY_VALUE, currentDirectPrice),
        );
        this.propertyValue.set(clampedBankPrice);
        if (this.fgtsAmount() > this.bankFinancing().maxFgts) {
          this.fgtsAmount.set(this.bankFinancing().maxFgts);
        }
        this.lastSyncedDirectPrice.set(currentDirectPrice);
        this.lastSyncedBankPrice.set(clampedBankPrice);
      }
    } else if (mode === 'direct') {
      const fluxo = this.directFlow();
      const currentBankPrice = this.propertyValue();
      if (fluxo && currentBankPrice !== this.lastSyncedBankPrice()) {
        const clampedDirectPrice = clampPropertyValue(
          currentBankPrice,
          fluxo.valorMinimo,
          fluxo.valorMaximo,
        );
        this.directPropertyValue.set(clampedDirectPrice);
        this.lastSyncedBankPrice.set(currentBankPrice);
        this.lastSyncedDirectPrice.set(clampedDirectPrice);
      }
    }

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
          acquisitionValue: this.rentalAcquisitionValue(),
          adr: this.rentalAdr(),
          occupancyPct: this.rentalOccupancyPct(),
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
      const termMonths = this.directTermMonths();
      const inccRate = this.directInccRate();
      const result = calculateDirectFlow({
        propertyValue: this.directPropertyValue(),
        planType: this.directPlanType(),
        termMonths,
        inccRate,
        config: fluxo,
      });
      this.liveAnnouncer.announce(
        `Modo fluxo direto. ${formatDirectFlowAnnouncement(result, termMonths, inccRate)}`,
      );
    }
  }

  onKeysBalanceHandoff(event: KeysBalanceHandoff): void {
    const maxBound = Math.max(MAX_PROPERTY_VALUE, event.propertyValue);
    const clampedValue = clampPropertyValue(event.propertyValue, MIN_PROPERTY_VALUE, maxBound);
    const clampedDownPayment = Math.min(100, Math.max(0, event.downPaymentPercent));
    const safeInccRate = event.inccRate > 0 && Number.isFinite(event.inccRate) ? event.inccRate : 0;
    const safeTermMonths =
      event.termMonths > 0 && Number.isFinite(event.termMonths) ? event.termMonths : 0;
    const clampedNominal = clampPropertyValue(event.nominalPropertyValue);

    this.propertyValue.set(clampedValue);
    this.lastSyncedBankPrice.set(clampedValue);
    this.lastSyncedDirectPrice.set(this.directPropertyValue());
    this.downPaymentPercent.set(clampedDownPayment);
    this.handoffContext.set({
      propertyValue: clampedValue,
      nominalPropertyValue: clampedNominal,
      downPaymentPercent: clampedDownPayment,
      inccRate: safeInccRate,
      termMonths: safeTermMonths,
    });
    this.fgtsAmount.set(0);
    this.simulatorMode.set('financing');

    const inccAnnouncement =
      safeInccRate > 0
        ? ` com INCC de ${formatDirectInccRateLabel(safeInccRate)} em ${safeTermMonths} meses`
        : ' em valores nominais';
    this.liveAnnouncer.announce(
      `Saldo das chaves transferido para financiamento bancário${inccAnnouncement}, com ${formatPercentPtBr(clampedDownPayment)} pago na obra. ${formatBankFinancingAnnouncement(this.bankFinancing())}`,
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
