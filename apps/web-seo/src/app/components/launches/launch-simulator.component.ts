import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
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
  formatDirectFlowAnnouncement,
  formatDirectTermSummary,
  formatShortStayRentalAnnouncement,
  resolveInitialPropertyValue,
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
  template: `
    <section
      id="simulador"
      aria-labelledby="simulator-heading"
      data-testid="launch-simulator"
      class="border-t border-border-subtle pt-10 scroll-mt-36"
    >
      @if (directFlow(); as fluxo) {
        <div ngTabs>
          <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div class="space-y-1.5">
              <h2 id="simulator-heading" class="type-heading-md text-ink">
                @if (simulatorMode() === 'rental' && rentalStudy()) {
                  Simule potencial de locação
                } @else {
                  Simule fluxo direto com a incorporadora
                }
              </h2>
              <p class="type-ui-label type-numeric font-normal leading-relaxed text-ink-muted">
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
                ngTabList
                aria-label="Modo da simulação"
                orientation="horizontal"
                selectionMode="follow"
                [selectedTab]="simulatorMode()"
                (selectedTabChange)="onSimulatorTabChange($event)"
                appM3Group
                class="items-center"
              >
                <button
                  type="button"
                  ngTab
                  value="direct"
                  appM3GroupItem
                  tone="canvas"
                  data-testid="simulator-mode-direct"
                  [active]="simulatorMode() === 'direct'"
                  class="type-ui-meta inline-flex min-h-[44px] items-center px-4 py-1.5 whitespace-nowrap sm:min-h-[38px]"
                >
                  Fluxo direto
                </button>
                <button
                  type="button"
                  ngTab
                  value="rental"
                  appM3GroupItem
                  tone="canvas"
                  data-testid="simulator-mode-rental"
                  [active]="simulatorMode() === 'rental'"
                  class="type-ui-meta inline-flex min-h-[44px] items-center px-4 py-1.5 whitespace-nowrap sm:min-h-[38px]"
                >
                  Locação e renda
                </button>
              </div>
            }
          </div>

          @if (rentalStudy(); as rental) {
            <div
              ngTabPanel
              appNonFocusableTabPanel
              value="direct"
              [hidden]="simulatorMode() !== 'direct'"
            >
              <ng-template ngTabContent />
              @if (simulatorMode() === 'direct') {
                <app-launch-direct-flow-simulator [item]="item()" [fluxo]="fluxo" />
              }
            </div>
            <div
              ngTabPanel
              appNonFocusableTabPanel
              value="rental"
              [hidden]="simulatorMode() !== 'rental'"
            >
              <ng-template ngTabContent />
              @if (simulatorMode() === 'rental') {
                <app-launch-rental-yield-simulator [item]="item()" [rental]="rental" />
              }
            </div>
          } @else {
            <app-launch-direct-flow-simulator [item]="item()" [fluxo]="fluxo" />
          }
        </div>
      } @else {
        <app-launch-bank-financing-simulator
          [item]="item()"
          [(propertyValue)]="propertyValue"
          [(downPaymentPercent)]="downPaymentPercent"
          [(fgtsAmount)]="fgtsAmount"
          [(termYears)]="termYears"
        />
      }
    </section>
  `,
})
export class LaunchSimulatorComponent {
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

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
      const result = calculateDirectFlow({
        propertyValue: fluxo.valorPadrao ?? resolveInitialPropertyValue(this.item().precoAPartirDe),
        planType: 'equal',
        termMonths,
        inccRate: 0,
        config: fluxo,
      });
      this.liveAnnouncer.announce(
        `Modo fluxo direto. ${formatDirectFlowAnnouncement(result, termMonths, 0)}`,
      );
    }
  }

  onSimulatorTabChange(value: string | undefined): void {
    if ((value === 'direct' || value === 'rental') && value !== this.simulatorMode()) {
      this.setSimulatorMode(value);
    }
  }
}
