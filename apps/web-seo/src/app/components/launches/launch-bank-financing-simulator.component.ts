import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LiveAnnouncerService, ToastService, UtmService, type Lancamento } from '../../core';
import {
  M3ButtonDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  ANNUAL_INTEREST_RATE,
  DEFAULT_AMORTIZATION_SYSTEM,
  DOWN_PAYMENT_PRESETS,
  FGTS_PRESETS,
  INTEREST_RATE_PRESETS,
  MAX_PROPERTY_VALUE,
  MIN_PROPERTY_VALUE,
  TERM_YEAR_PRESETS,
  buildBankFinancingCopySummary,
  calculateBankFinancing,
  clampAnnualInterestRate,
  clampPropertyValue,
  clampTermYears,
  formatBankFinancingAnnouncement,
  resolveActiveHandoff,
  type AmortizationSystem,
  type KeysBalanceHandoff,
} from './launch-simulator.calculations';
import {
  buildBankFinancingDisplayValues,
  buildBankFinancingWhatsAppMessage,
  buildDownPaymentOptions,
  buildFgtsCapNotice,
  buildHandoffNotice,
  createBankFinancingFields,
  formatAnnualRatePercentInput,
  type DownPaymentOption,
} from './launch-bank-financing-inputs.helpers';
import { buildBankFinancingShareUrl } from './launch-simulator-url.helpers';
import { GlossaryTermComponent } from './glossary-term.component';
import { SimulatorPriceControlComponent } from './simulator-price-control.component';

export type { DownPaymentOption };

const COPIED_FEEDBACK_DURATION_MS = 2_000;
const SUMMARY_COPIED_MESSAGE = 'Resumo da simulação copiado.';
const LINK_COPIED_MESSAGE = 'Link da simulação copiado.';
const COPY_ERROR_MESSAGE = 'Não foi possível copiar para a área de transferência.';

@Component({
  selector: 'app-launch-bank-financing-simulator',
  imports: [
    M3ButtonDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    TerracoIconComponent,
    SimulatorPriceControlComponent,
    GlossaryTermComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './launch-bank-financing-simulator.component.html',
})
export class LaunchBankFinancingSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly handoffNoticeRef = viewChild<ElementRef<HTMLElement>>('handoffNotice');

  readonly item = input.required<Lancamento>();
  readonly showHeader = input(true);
  readonly handoffDownPaymentPercent = input<number | null>(null);
  readonly handoffContext = model<KeysBalanceHandoff | null>(null);
  readonly maxPropertyValue = input(MAX_PROPERTY_VALUE);
  readonly propertyValue = model.required<number>();
  readonly downPaymentPercent = model.required<number>();
  readonly fgtsAmount = model.required<number>();
  readonly termYears = model.required<number>();
  readonly amortizationSystem = model<AmortizationSystem>(DEFAULT_AMORTIZATION_SYSTEM);
  readonly annualInterestRate = model<number>(ANNUAL_INTEREST_RATE);
  readonly scenarioInteract = output<void>();

  readonly minPropertyValue = MIN_PROPERTY_VALUE;
  readonly effectiveMaxPropertyValue = computed(() =>
    Math.max(MAX_PROPERTY_VALUE, this.maxPropertyValue(), this.propertyValue()),
  );
  readonly downPaymentPresets = DOWN_PAYMENT_PRESETS;
  readonly fgtsPresets = FGTS_PRESETS;
  readonly termYearPresets = TERM_YEAR_PRESETS;
  readonly interestRatePresets = INTEREST_RATE_PRESETS;

  private readonly fgtsCustomCapped = signal(false);
  readonly summaryCopied = signal(false);
  readonly linkCopied = signal(false);
  private summaryResetTimer: ReturnType<typeof setTimeout> | null = null;
  private linkResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.summaryResetTimer !== null) clearTimeout(this.summaryResetTimer);
      if (this.linkResetTimer !== null) clearTimeout(this.linkResetTimer);
    });
  }

  readonly downPaymentOptions = computed<readonly DownPaymentOption[]>(() =>
    buildDownPaymentOptions(
      this.downPaymentPresets,
      this.handoffContext()?.downPaymentPercent ?? this.handoffDownPaymentPercent(),
    ),
  );

  readonly activeHandoff = computed(() =>
    resolveActiveHandoff(this.handoffContext(), this.propertyValue(), this.downPaymentPercent()),
  );

  readonly result = computed(() =>
    calculateBankFinancing({
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fixedCashDownPayment: this.activeHandoff()?.paidConstructionAmount,
      fgtsAmount: this.fgtsAmount(),
      termYears: this.termYears(),
      amortizationSystem: this.amortizationSystem(),
      annualInterestRate: this.annualInterestRate(),
    }),
  );

  readonly display = computed(() =>
    buildBankFinancingDisplayValues(this.propertyValue(), this.result()),
  );

  readonly handoffNotice = computed(() =>
    buildHandoffNotice(
      this.handoffContext(),
      this.handoffDownPaymentPercent(),
      this.downPaymentPercent(),
      this.propertyValue(),
      this.result(),
    ),
  );

  readonly fgtsCapNotice = computed(() =>
    buildFgtsCapNotice(
      this.result().maxFgts,
      this.fgtsPresets,
      this.fgtsCustomCapped(),
      this.downPaymentPercent(),
      this.handoffNotice() !== null,
    ),
  );

  readonly propertyValueHint = computed(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && Number.isFinite(price) && price > 0
      ? 'Baseado no valor inicial do lançamento'
      : 'Valor de referência ajustável';
  });

  readonly whatsappSimulationHref = computed(() =>
    this.utmService.buildWhatsAppUrl(
      buildBankFinancingWhatsAppMessage(
        this.item(),
        this.termYears(),
        this.result(),
        this.display(),
        this.handoffNotice(),
      ),
    ),
  );

  private readonly fields = createBankFinancingFields({
    downPaymentPercent: this.downPaymentPercent,
    fgtsAmount: this.fgtsAmount,
    termYears: this.termYears,
    annualInterestRate: this.annualInterestRate,
    fgtsCustomCapped: this.fgtsCustomCapped,
    getResult: () => this.result(),
    applyHandoffPropertySync: (percent) => this.applyHandoffPropertySync(percent),
    clampFgtsToMax: () => this.clampFgtsToMax(),
    notifyDebounced: () => this.notifyDebouncedInteraction(),
    notifyImmediate: () => this.notifyImmediateInteraction(),
  });

  readonly downPaymentField = this.fields.downPaymentField;
  readonly fgtsField = this.fields.fgtsField;
  readonly termField = this.fields.termField;
  readonly rateField = this.fields.rateField;

  formatRatePresetLabel(rate: number): string {
    return formatAnnualRatePercentInput(rate);
  }

  isRatePresetActive(presetRate: number): boolean {
    return Math.abs(this.annualInterestRate() - presetRate) < 0.00005;
  }

  isFgtsPresetDisabled(amount: number): boolean {
    return amount > 0 && amount > this.result().maxFgts;
  }

  selectAmortizationSystem(system: AmortizationSystem): void {
    this.amortizationSystem.set(system);
    this.notifyImmediateInteraction();
  }

  onPropertyPriceDebouncedChange(): void {
    this.clearHandoffContext();
    this.clampFgtsToMax();
    this.notifyDebouncedInteraction();
  }

  onPropertyPriceImmediateChange(): void {
    this.clearHandoffContext();
    this.clampFgtsToMax();
    this.notifyImmediateInteraction();
  }

  private clearHandoffContext(): void {
    if (this.handoffContext() !== null) {
      this.handoffContext.set(null);
    }
  }

  selectDownPaymentPercent(percent: number): void {
    this.applyHandoffPropertySync(percent);
    this.downPaymentField.resetEditing();
    this.downPaymentPercent.set(percent);
    this.fgtsCustomCapped.set(false);
    this.clampFgtsToMax();
    this.notifyImmediateInteraction();
  }

  selectFgtsAmount(amount: number): void {
    if (this.isFgtsPresetDisabled(amount)) return;
    this.fgtsField.resetEditing();
    this.fgtsCustomCapped.set(false);
    this.fgtsAmount.set(Math.min(Math.max(0, amount), this.result().maxFgts));
    this.notifyImmediateInteraction();
  }

  selectTermYears(years: number): void {
    this.termField.resetEditing();
    this.termYears.set(clampTermYears(years));
    this.notifyImmediateInteraction();
  }

  selectAnnualInterestRate(rate: number): void {
    this.rateField.resetEditing();
    this.annualInterestRate.set(clampAnnualInterestRate(rate));
    this.notifyImmediateInteraction();
  }

  async copySummary(): Promise<void> {
    if (!this.isBrowser) return;
    const summary = buildBankFinancingCopySummary({
      launchName: this.item().nome,
      neighborhood: this.item().bairro,
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      termYears: this.termYears(),
      result: this.result(),
    });
    await this.performCopy(summary, this.summaryCopied, SUMMARY_COPIED_MESSAGE, 'summary');
  }

  async copyShareLink(): Promise<void> {
    if (!this.isBrowser) return;
    this.scenarioInteract.emit();
    const baseHref =
      this.document.defaultView?.location.href ||
      `https://meuterraco.com.br/lancamentos/${this.item().slug}`;
    const shareUrl = buildBankFinancingShareUrl(baseHref, {
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fgtsAmount: this.result().clampedFgts,
      termYears: this.termYears(),
      amortizationSystem: this.amortizationSystem(),
      annualInterestRate: this.annualInterestRate(),
    });
    await this.performCopy(shareUrl, this.linkCopied, LINK_COPIED_MESSAGE, 'link');
  }

  focusHandoffNotice(): void {
    this.handoffNoticeRef()?.nativeElement.focus();
  }

  private notifyDebouncedInteraction(): void {
    this.scenarioInteract.emit();
    this.liveAnnouncer.announceDebounced(formatBankFinancingAnnouncement(this.result()));
  }

  private notifyImmediateInteraction(): void {
    this.scenarioInteract.emit();
    this.liveAnnouncer.announce(formatBankFinancingAnnouncement(this.result()));
  }

  private applyHandoffPropertySync(percent: number): void {
    const context = this.handoffContext();
    if (context && context.inccRate > 0) {
      const clampedHandoffPercent = Math.min(100, Math.max(0, context.downPaymentPercent));
      const clampedNominal = clampPropertyValue(context.nominalPropertyValue);
      if (percent !== clampedHandoffPercent && this.propertyValue() === context.propertyValue) {
        this.propertyValue.set(clampedNominal);
      } else if (percent === clampedHandoffPercent && this.propertyValue() === clampedNominal) {
        this.propertyValue.set(context.propertyValue);
      }
    }
  }

  private clampFgtsToMax(): void {
    const maxFgts = this.result().maxFgts;
    if (this.fgtsAmount() > maxFgts) this.fgtsAmount.set(maxFgts);
  }

  private async performCopy(
    text: string,
    copiedSignal: typeof this.summaryCopied,
    successMessage: string,
    timerKey: 'summary' | 'link',
  ): Promise<void> {
    const canCopy =
      typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function';
    try {
      if (!canCopy) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      copiedSignal.set(true);
      this.toast.success(successMessage);
      this.liveAnnouncer.announce(successMessage);
      const reset = () => copiedSignal.set(false);
      if (timerKey === 'summary') {
        if (this.summaryResetTimer !== null) clearTimeout(this.summaryResetTimer);
        this.summaryResetTimer = setTimeout(reset, COPIED_FEEDBACK_DURATION_MS);
      } else {
        if (this.linkResetTimer !== null) clearTimeout(this.linkResetTimer);
        this.linkResetTimer = setTimeout(reset, COPIED_FEEDBACK_DURATION_MS);
      }
    } catch {
      copiedSignal.set(false);
      this.toast.error(COPY_ERROR_MESSAGE);
      this.liveAnnouncer.announce(COPY_ERROR_MESSAGE);
    }
  }
}
