import { computed, linkedSignal, signal, type Signal } from '@angular/core';

/**
 * Formats a finite integer using pt-BR thousands separators without any unit prefix/suffix
 * (e.g. `895000` -> `"895.000"`).
 */
export function formatIntegerPtBr(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return safe.toLocaleString('pt-BR');
}

/**
 * Formats a finite decimal using pt-BR decimal separator without any unit prefix/suffix
 * (e.g. `10.5` -> `"10,5"`, `20` -> `"20"`).
 */
export function formatDecimalPtBr(value: number, maxFractionDigits = 2): string {
  const factor = Math.pow(10, maxFractionDigits);
  const safe = Number.isFinite(value) ? Math.round(value * factor) / factor : 0;
  return safe.toLocaleString('pt-BR', { maximumFractionDigits: maxFractionDigits });
}

export interface NumericFieldConfig {
  readonly source: () => number;
  /** Formats the numeric value for rest display (without prefix/suffix unit strings). */
  readonly format: (value: number) => string;
  /** Optional formatter used while focused; defaults to `format`. */
  readonly formatEdit?: (value: number) => string;
  readonly parse: (raw: string) => number | null;
  readonly isLiveValid: (parsed: number) => boolean;
  readonly clamp: (parsed: number) => number;
  readonly isDifferent?: (next: number, current: number) => boolean;
  readonly onLiveApply: (parsed: number) => void;
  readonly onCommitApply: (clamped: number, parsed: number, changed: boolean) => void;
  /** Concise error message shown when live input is empty, unparseable, or out of range. */
  readonly formatRangeError?: (parsed: number | null) => string;
  /** Concise message shown when an out-of-range commit was clamped on blur/Enter. */
  readonly formatClampedMessage?: (clamped: number, parsed: number) => string;
  /** Concise message shown when an unparseable commit was reverted to the current value. */
  readonly formatInvalidMessage?: (current: number) => string;
}

export interface NumericFieldController {
  readonly displayed: Signal<string>;
  readonly invalid: Signal<boolean>;
  readonly supportingText: Signal<string | null>;
  resetEditing(): void;
  onFocus(): void;
  onInput(event: Event): void;
  onCommit(event?: Event): void;
}

export function createNumericFieldController(config: NumericFieldConfig): NumericFieldController {
  const isEditing = signal(false);
  const invalid = signal(false);
  const supportingText = signal<string | null>(null);

  const draft = linkedSignal({
    source: config.source,
    computation: (current) => config.format(current),
  });

  const displayed = computed(() => (isEditing() ? draft() : config.format(config.source())));

  const valuesDiffer = (a: number, b: number): boolean =>
    config.isDifferent ? config.isDifferent(a, b) : a !== b;

  return {
    displayed,
    invalid: invalid.asReadonly(),
    supportingText: supportingText.asReadonly(),
    resetEditing(): void {
      isEditing.set(false);
      invalid.set(false);
      supportingText.set(null);
    },
    onFocus(): void {
      isEditing.set(true);
      invalid.set(false);
      supportingText.set(null);
      const formatOnFocus = config.formatEdit ?? config.format;
      draft.set(formatOnFocus(config.source()));
    },
    onInput(event: Event): void {
      const inputEl = event.target as HTMLInputElement | null;
      if (!inputEl) return;

      isEditing.set(true);
      draft.set(inputEl.value);

      const parsed = config.parse(inputEl.value);
      if (parsed === null || !config.isLiveValid(parsed)) {
        invalid.set(true);
        supportingText.set(config.formatRangeError ? config.formatRangeError(parsed) : null);
        return;
      }

      invalid.set(false);
      supportingText.set(null);
      config.onLiveApply(parsed);
      draft.set(inputEl.value);
    },
    onCommit(event?: Event): void {
      const inputEl = event?.target as HTMLInputElement | null;
      const raw = inputEl ? inputEl.value : draft();
      const parsed = config.parse(raw);
      isEditing.set(false);

      if (parsed === null) {
        const current = config.source();
        const formatted = config.format(current);
        draft.set(formatted);
        if (inputEl) inputEl.value = formatted;
        invalid.set(true);
        const msg = config.formatInvalidMessage
          ? config.formatInvalidMessage(current)
          : config.formatRangeError
            ? config.formatRangeError(null)
            : null;
        supportingText.set(msg);
        return;
      }

      const clamped = config.clamp(parsed);
      const current = config.source();
      const changed = valuesDiffer(clamped, current);
      const wasClamped = valuesDiffer(clamped, parsed);

      config.onCommitApply(clamped, parsed, changed);

      const formatted = config.format(clamped);
      draft.set(formatted);
      if (inputEl) inputEl.value = formatted;

      if (wasClamped) {
        invalid.set(true);
        const msg = config.formatClampedMessage
          ? config.formatClampedMessage(clamped, parsed)
          : config.formatRangeError
            ? config.formatRangeError(parsed)
            : null;
        supportingText.set(msg);
      } else {
        invalid.set(false);
        supportingText.set(null);
      }
    },
  };
}
