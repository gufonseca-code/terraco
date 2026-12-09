import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { type Lancamento, type LaunchDirectFlowConfig, type LaunchRentalStudy } from '../../core';
import { M3ChipDirective } from '../shared/m3-tactile.directives';
import { LaunchBankFinancingSimulatorComponent } from './launch-bank-financing-simulator.component';
import { LaunchDirectFlowSimulatorComponent } from './launch-direct-flow-simulator.component';
import { LaunchRentalYieldSimulatorComponent } from './launch-rental-yield-simulator.component';
import {
  calculateBankFinancing,
  formatDirectTermSummary,
  resolveInitialPropertyValue,
  type SimulatorMode,
} from './launch-simulator.calculations';

@Component({
  selector: 'app-launch-simulator',
  imports: [
    M3ChipDirective,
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
  }
}
