import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
  consumeSimulatorQueryEcho,
  createSimulatorUrlSyncState,
  navigateSimulatorQueryParams,
  parseSimulatorQueryParams,
  readBrowserSearchQueryParams,
  readInitialSimulatorQueryParams,
  resolveSimulatorMode,
  type ParsedSimulatorQueryParams,
} from './launch-simulator-url.helpers';

interface SimulatorRouteState {
  readonly item: Lancamento;
  readonly slug: string;
  readonly query: ParsedSimulatorQueryParams;
  readonly resolvedMode: SimulatorMode;
  readonly needsUrlNormalization: boolean;
}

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

  private readonly externalRouteQuery = signal<ParsedSimulatorQueryParams>(
    readInitialSimulatorQueryParams(
      this.route?.snapshot?.queryParamMap,
      isPlatformBrowser(this.platformId),
      this.document,
    ),
  );
  private readonly urlSyncState = createSimulatorUrlSyncState();

  private readonly itemSlug = computed(() => this.item().slug);

  readonly directFlow = computed<LaunchDirectFlowConfig | null>(
    () => this.item().fluxoDireto ?? null,
  );
  readonly rentalStudy = computed<LaunchRentalStudy | null>(
    () => this.item().potencialLocacao ?? null,
  );

  private readonly routeState = computed<SimulatorRouteState>(() => {
    const currentItem = this.item();
    const query = this.externalRouteQuery();
    const resolved = resolveSimulatorMode(query, {
      hasDirectFlow: currentItem.fluxoDireto != null,
      hasRentalStudy: currentItem.potencialLocacao != null,
    });
    return {
      item: currentItem,
      slug: currentItem.slug,
      query,
      resolvedMode: resolved.mode,
      needsUrlNormalization: resolved.needsUrlNormalization,
    };
  });

  readonly simulatorMode = linkedSignal<SimulatorRouteState, SimulatorMode>({
    source: this.routeState,
    computation: (state) => state.resolvedMode,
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
    source: this.routeState,
    computation: (state) =>
      state.query.propertyValue ?? resolveInitialPropertyValue(state.item.precoAPartirDe),
  });
  readonly downPaymentPercent = linkedSignal({
    source: this.routeState,
    computation: (state) => state.query.downPaymentPercent ?? 20,
  });
  readonly handoffContext = linkedSignal<SimulatorRouteState, KeysBalanceHandoff | null>({
    source: this.routeState,
    computation: () => null,
  });
  readonly handoffDownPaymentPercent = computed(
    () => this.handoffContext()?.downPaymentPercent ?? null,
  );
  readonly bankMaxPropertyValue = computed(() =>
    Math.max(MAX_PROPERTY_VALUE, this.propertyValue()),
  );
  readonly fgtsAmount = linkedSignal({
    source: this.routeState,
    computation: (state) => state.query.fgtsAmount ?? 0,
  });
  readonly termYears = linkedSignal({
    source: this.routeState,
    computation: (state) => state.query.termYears ?? 30,
  });
  readonly amortizationSystem = linkedSignal<SimulatorRouteState, AmortizationSystem>({
    source: this.routeState,
    computation: (state) => state.query.amortizationSystem ?? DEFAULT_AMORTIZATION_SYSTEM,
  });
  readonly annualInterestRate = linkedSignal({
    source: this.routeState,
    computation: (state) => state.query.annualInterestRate ?? ANNUAL_INTEREST_RATE,
  });

  private readonly bankFinancing = computed(() =>
    calculateBankFinancing({
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fgtsAmount: this.fgtsAmount(),
      termYears: this.termYears(),
      amortizationSystem: this.amortizationSystem(),
      annualInterestRate: this.annualInterestRate(),
    }),
  );

  readonly cashDownPayment = computed(() => this.bankFinancing().cashDownPayment);
  readonly financedAmount = computed(() => this.bankFinancing().financedAmount);
  readonly estimatedMonthlyPayment = computed(() => this.bankFinancing().estimatedMonthlyPayment);

  constructor() {
    if (this.route?.queryParamMap) {
      let isFirstEmission = true;
      this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
        const first = isFirstEmission;
        isFirstEmission = false;
        if (consumeSimulatorQueryEcho(this.urlSyncState, map)) return;
        this.externalRouteQuery.set(
          first && map.keys.length === 0
            ? readBrowserSearchQueryParams(isPlatformBrowser(this.platformId), this.document)
            : parseSimulatorQueryParams(map),
        );
      });
    }

    effect(() => {
      const state = this.routeState();
      if (state.needsUrlNormalization && isPlatformBrowser(this.platformId)) {
        untracked(() => this.syncSimulatorUrl(state.resolvedMode));
      }
    });
  }

  setSimulatorMode(mode: SimulatorMode): void {
    const resolvedMode = resolveSimulatorMode(
      { hasAnyParam: true, mode },
      {
        hasDirectFlow: this.directFlow() !== null,
        hasRentalStudy: this.rentalStudy() !== null,
      },
    ).mode;
    this.simulatorMode.set(resolvedMode);
    this.syncSimulatorUrl(resolvedMode);

    if (resolvedMode === 'financing') {
      this.liveAnnouncer.announce(
        `Modo financiamento bancário. ${formatBankFinancingAnnouncement(this.bankFinancing())}`,
      );
    } else if (resolvedMode === 'rental' && this.rentalStudy()) {
      const shortStay = this.rentalStudy()?.curtaDuracao;
      this.liveAnnouncer.announce(
        shortStay
          ? `Modo locação e renda. ${formatShortStayRentalAnnouncement(
              calculateShortStayRental({
                acquisitionValue: this.rentalAcquisitionValue(),
                adr: this.rentalAdr(),
                occupancyPct: this.rentalOccupancyPct(),
                opexPct: shortStay.opexPadraoPct ?? 30,
                daysPerMonth: shortStay.diasPorMes ?? 30.4,
              }),
            )}`
          : 'Modo locação e renda selecionado.',
      );
    } else {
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
    this.syncSimulatorUrl('financing');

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
    this.syncSimulatorUrl('financing');
  }

  private syncSimulatorUrl(mode: SimulatorMode): void {
    if (!isPlatformBrowser(this.platformId) || !this.router || !this.route) {
      return;
    }
    navigateSimulatorQueryParams(this.router, this.route, this.urlSyncState, mode, {
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fgtsAmount: this.bankFinancing().clampedFgts,
      termYears: this.termYears(),
      amortizationSystem: this.amortizationSystem(),
      annualInterestRate: this.annualInterestRate(),
    });
  }
}
