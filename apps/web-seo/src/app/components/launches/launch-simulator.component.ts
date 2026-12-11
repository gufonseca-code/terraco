import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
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
  ANNUAL_INTEREST_RATE,
  DEFAULT_AMORTIZATION_SYSTEM,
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
  type AmortizationSystem,
  type DirectPlanType,
  type KeysBalanceHandoff,
  type SimulatorMode,
} from './launch-simulator.calculations';
import {
  buildBankFinancingQueryParams,
  parseSimulatorQueryParams,
  type ParsedSimulatorQueryParams,
} from './launch-simulator-url.helpers';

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
  private readonly router = inject(Router, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly bankFinancingSimulator = viewChild(LaunchBankFinancingSimulatorComponent);

  readonly item = input.required<Lancamento>();

  private initialSlug: string | null = null;
  private readonly initialQuery = this.readInitialQueryParams();

  private readonly itemSlug = computed(() => this.item().slug);

  readonly directFlow = computed<LaunchDirectFlowConfig | null>(
    () => this.item().fluxoDireto ?? null,
  );
  readonly rentalStudy = computed<LaunchRentalStudy | null>(
    () => this.item().potencialLocacao ?? null,
  );

  readonly simulatorMode = linkedSignal<string, SimulatorMode>({
    source: this.itemSlug,
    computation: (slug) => {
      if (this.isInitialSlug(slug) && this.initialQuery.hasAnyParam) {
        if (this.initialQuery.mode) {
          return this.initialQuery.mode;
        }
        if (
          this.initialQuery.propertyValue !== undefined ||
          this.initialQuery.downPaymentPercent !== undefined ||
          this.initialQuery.fgtsAmount !== undefined ||
          this.initialQuery.termYears !== undefined ||
          this.initialQuery.amortizationSystem !== undefined ||
          this.initialQuery.annualInterestRate !== undefined
        ) {
          return 'financing';
        }
      }
      return 'direct';
    },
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
    computation: (currentItem) => {
      if (this.isInitialSlug(currentItem.slug) && this.initialQuery.propertyValue !== undefined) {
        return this.initialQuery.propertyValue;
      }
      return resolveInitialPropertyValue(currentItem.precoAPartirDe);
    },
  });
  readonly downPaymentPercent = linkedSignal({
    source: this.itemSlug,
    computation: (slug) =>
      this.isInitialSlug(slug) && this.initialQuery.downPaymentPercent !== undefined
        ? this.initialQuery.downPaymentPercent
        : 20,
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
    computation: (slug) =>
      this.isInitialSlug(slug) && this.initialQuery.fgtsAmount !== undefined
        ? this.initialQuery.fgtsAmount
        : 0,
  });
  readonly termYears = linkedSignal({
    source: this.itemSlug,
    computation: (slug) =>
      this.isInitialSlug(slug) && this.initialQuery.termYears !== undefined
        ? this.initialQuery.termYears
        : 30,
  });
  readonly amortizationSystem = linkedSignal<string, AmortizationSystem>({
    source: this.itemSlug,
    computation: (slug) =>
      this.isInitialSlug(slug) && this.initialQuery.amortizationSystem !== undefined
        ? this.initialQuery.amortizationSystem
        : DEFAULT_AMORTIZATION_SYSTEM,
  });
  readonly annualInterestRate = linkedSignal({
    source: this.itemSlug,
    computation: (slug) =>
      this.isInitialSlug(slug) && this.initialQuery.annualInterestRate !== undefined
        ? this.initialQuery.annualInterestRate
        : ANNUAL_INTEREST_RATE,
  });

  private readonly bankFinancing = computed(() => {
    const monthlyCosts = this.item().custosMensaisEstimados;
    return calculateBankFinancing({
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fgtsAmount: this.fgtsAmount(),
      termYears: this.termYears(),
      amortizationSystem: this.amortizationSystem(),
      annualInterestRate: this.annualInterestRate(),
      monthlyCondoFee: monthlyCosts?.condominioMensal,
      monthlyIptu: monthlyCosts?.iptuMensal,
    });
  });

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
        const monthlyCosts = this.item().custosMensaisEstimados;
        const result = calculateShortStayRental({
          acquisitionValue: this.rentalAcquisitionValue(),
          adr: this.rentalAdr(),
          occupancyPct: this.rentalOccupancyPct(),
          opexPct: shortStay.opexPadraoPct ?? 30,
          daysPerMonth: shortStay.diasPorMes ?? 30.4,
          monthlyCondoFee: monthlyCosts?.condominioMensal,
          monthlyIptu: monthlyCosts?.iptuMensal,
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

  syncBankFinancingUrl(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const queryParams = buildBankFinancingQueryParams({
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fgtsAmount: this.bankFinancing().clampedFgts,
      termYears: this.termYears(),
      amortizationSystem: this.amortizationSystem(),
      annualInterestRate: this.annualInterestRate(),
    });
    if (this.router && this.route) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams,
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  private isInitialSlug(slug: string): boolean {
    if (this.initialSlug === null) {
      this.initialSlug = slug;
    }
    return this.initialSlug === slug;
  }

  private readInitialQueryParams(): ParsedSimulatorQueryParams {
    const routeQueryMap = this.route?.snapshot.queryParamMap;
    if (routeQueryMap && routeQueryMap.keys.length > 0) {
      return parseSimulatorQueryParams(routeQueryMap);
    }
    if (isPlatformBrowser(this.platformId)) {
      const search = this.document.defaultView?.location.search ?? '';
      if (search) {
        return parseSimulatorQueryParams(new URLSearchParams(search));
      }
    }
    return { hasAnyParam: false };
  }
}
