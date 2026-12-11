import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { formatCurrencyBRL, type LaunchFloorPlan } from '../../core';
import { M3NumericFieldComponent } from '../shared/m3-numeric-field.component';
import {
  createNumericFieldController,
  formatIntegerPtBr,
} from '../shared/m3-numeric-field.helpers';
import { M3ChipDirective } from '../shared/m3-tactile.directives';
import {
  calculateSliderProgressPercent,
  clampPropertyValue,
} from './launch-simulator.calculations';
import {
  buildPricePresets,
  computeAdaptiveSliderStep,
  parseCurrencyDigits,
} from './simulator-price-control.helpers';
import { SIMULATOR_RANGE_STYLES } from './launch-simulator.styles';

/**
 * Shared property price input control combining:
 * 1. Direct formatted BRL numeric field (`inputmode="numeric"`)
 * 2. Quick floor-plan or range-quartile preset chips
 * 3. Adaptive coarse range slider (capped at 40–60 steps)
 */
@Component({
  selector: 'app-simulator-price-control',
  imports: [M3ChipDirective, M3NumericFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block min-w-0',
  },
  styles: [SIMULATOR_RANGE_STYLES],
  templateUrl: './simulator-price-control.component.html',
})
export class SimulatorPriceControlComponent {
  readonly value = model.required<number>();
  readonly min = input.required<number>();
  readonly max = input.required<number>();
  readonly label = input.required<string>();
  readonly sliderId = input.required<string>();
  readonly sliderAriaLabel = input.required<string>();
  readonly centerHint = input<string>('');
  readonly plantas = input<readonly LaunchFloorPlan[] | undefined>(undefined);

  /** Emitted on slider drag or live numeric typing (parent should debounce announcements). */
  readonly valueDebouncedChange = output<number>();
  /** Emitted on preset chip selection or committed blur/Enter clamping (parent announces immediately). */
  readonly valueImmediateChange = output<number>();

  readonly numericInputId = computed(() => `${this.sliderId()}-input`);
  readonly formattedValue = computed(() => formatCurrencyBRL(this.value()));
  readonly formattedMin = computed(() => formatCurrencyBRL(this.min()));
  readonly formattedMax = computed(() => formatCurrencyBRL(this.max()));
  readonly adaptiveStep = computed(() => computeAdaptiveSliderStep(this.min(), this.max()));

  readonly presets = computed(() => buildPricePresets(this.plantas(), this.min(), this.max()));

  readonly sliderProgress = computed(
    () => `${calculateSliderProgressPercent(this.value(), this.min(), this.max())}%`,
  );

  readonly priceField = createNumericFieldController({
    source: () => this.value(),
    format: formatIntegerPtBr,
    formatEdit: (val) => String(Math.round(val)),
    parse: parseCurrencyDigits,
    isLiveValid: (parsed) => parsed >= this.min() && parsed <= this.max(),
    clamp: (parsed) => clampPropertyValue(parsed, this.min(), this.max()),
    onLiveApply: (parsed) => {
      this.value.set(parsed);
      this.valueDebouncedChange.emit(parsed);
    },
    onCommitApply: (clamped, _parsed, changed) => {
      this.value.set(clamped);
      if (changed) {
        this.valueImmediateChange.emit(clamped);
      }
    },
    formatRangeError: () => `Informe entre ${this.formattedMin()} e ${this.formattedMax()}`,
    formatClampedMessage: (clamped) =>
      `Ajustado para ${formatCurrencyBRL(clamped)} (entre ${this.formattedMin()} e ${this.formattedMax()}).`,
    formatInvalidMessage: (current) => `Valor inválido. Mantido em ${formatCurrencyBRL(current)}.`,
  });

  onSliderInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;
    const parsed = Number(inputEl.value);
    if (!Number.isFinite(parsed)) return;

    const clamped = clampPropertyValue(parsed, this.min(), this.max());
    this.priceField.resetEditing();
    this.value.set(clamped);
    this.valueDebouncedChange.emit(clamped);
  }

  selectPreset(presetValue: number): void {
    const clamped = clampPropertyValue(presetValue, this.min(), this.max());
    this.priceField.resetEditing();
    this.value.set(clamped);
    this.valueImmediateChange.emit(clamped);
  }
}
