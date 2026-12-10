import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';
import { formatCurrencyBRL, type LaunchFloorPlan } from '../../core';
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
  imports: [M3ChipDirective],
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
  readonly inputHint = input<string>('');
  readonly plantas = input<readonly LaunchFloorPlan[] | undefined>(undefined);

  /** Emitted on slider drag or live numeric typing (parent should debounce announcements). */
  readonly valueDebouncedChange = output<number>();
  /** Emitted on preset chip selection or committed blur/Enter clamping (parent announces immediately). */
  readonly valueImmediateChange = output<number>();

  private readonly isEditing = signal(false);

  readonly numericInputId = computed(() => `${this.sliderId()}-input`);
  readonly clampNoticeId = computed(() => `${this.numericInputId()}-status`);
  readonly formattedValue = computed(() => formatCurrencyBRL(this.value()));
  readonly formattedMin = computed(() => formatCurrencyBRL(this.min()));
  readonly formattedMax = computed(() => formatCurrencyBRL(this.max()));
  readonly adaptiveStep = computed(() => computeAdaptiveSliderStep(this.min(), this.max()));

  readonly presets = computed(() => buildPricePresets(this.plantas(), this.min(), this.max()));

  readonly sliderProgress = computed(
    () => `${calculateSliderProgressPercent(this.value(), this.min(), this.max())}%`,
  );

  readonly clampNotice = linkedSignal<string, string | null>({
    source: () => `${this.min()}-${this.max()}`,
    computation: () => null,
  });

  readonly draftInputValue = linkedSignal({
    source: this.value,
    computation: (current) => formatCurrencyBRL(current),
  });

  readonly displayedInputValue = computed(() =>
    this.isEditing() ? this.draftInputValue() : this.formattedValue(),
  );

  onNumericFocus(): void {
    this.isEditing.set(true);
    this.draftInputValue.set(this.formattedValue());
  }

  onNumericInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;

    this.isEditing.set(true);
    this.draftInputValue.set(inputEl.value);

    const parsed = parseCurrencyDigits(inputEl.value);
    if (parsed === null) return;

    if (parsed >= this.min() && parsed <= this.max()) {
      this.clampNotice.set(null);
      this.value.set(parsed);
      this.draftInputValue.set(inputEl.value);
      this.valueDebouncedChange.emit(parsed);
    }
  }

  onNumericCommit(event?: Event): void {
    const inputEl = event?.target as HTMLInputElement | null;
    const raw = inputEl ? inputEl.value : this.draftInputValue();
    const parsed = parseCurrencyDigits(raw);

    this.isEditing.set(false);

    if (parsed === null) {
      const current = this.value();
      this.clampNotice.set(null);
      this.draftInputValue.set(formatCurrencyBRL(current));
      if (inputEl) {
        inputEl.value = formatCurrencyBRL(current);
      }
      return;
    }

    const minBound = this.min();
    const maxBound = this.max();
    const clamped = clampPropertyValue(parsed, minBound, maxBound);
    const formatted = formatCurrencyBRL(clamped);
    const changed = clamped !== this.value();

    if (parsed < minBound) {
      this.clampNotice.set(`Valor ajustado para o mínimo de ${formatCurrencyBRL(minBound)}.`);
    } else if (parsed > maxBound) {
      this.clampNotice.set(`Valor ajustado para o máximo de ${formatCurrencyBRL(maxBound)}.`);
    } else {
      this.clampNotice.set(null);
    }

    this.value.set(clamped);
    this.draftInputValue.set(formatted);
    if (inputEl) {
      inputEl.value = formatted;
    }

    if (changed) {
      this.valueImmediateChange.emit(clamped);
    }
  }

  onSliderInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;
    const parsed = Number(inputEl.value);
    if (!Number.isFinite(parsed)) return;

    const clamped = clampPropertyValue(parsed, this.min(), this.max());
    this.isEditing.set(false);
    this.clampNotice.set(null);
    this.value.set(clamped);
    this.draftInputValue.set(formatCurrencyBRL(clamped));
    this.valueDebouncedChange.emit(clamped);
  }

  selectPreset(presetValue: number): void {
    const clamped = clampPropertyValue(presetValue, this.min(), this.max());
    this.isEditing.set(false);
    this.clampNotice.set(null);
    this.value.set(clamped);
    this.draftInputValue.set(formatCurrencyBRL(clamped));
    this.valueImmediateChange.emit(clamped);
  }
}
