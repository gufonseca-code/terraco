import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { M3NumericFieldComponent } from './m3-numeric-field.component';
import {
  createNumericFieldController,
  formatDecimalPtBr,
  formatIntegerPtBr,
} from './m3-numeric-field.helpers';

describe('M3NumericFieldComponent', () => {
  let fixture: ComponentFixture<M3NumericFieldComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [M3NumericFieldComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(M3NumericFieldComponent);
    fixture.componentRef.setInput('inputId', 'test-numeric');
    fixture.componentRef.setInput('value', '895.000');
  });

  it('renders a flat 8px (rounded-sm) outlined container without shadow-chip and preserves :focus-visible', async () => {
    fixture.componentRef.setInput('prefix', 'R$');
    fixture.componentRef.setInput('testId', 'price-input');
    fixture.componentRef.setInput('ariaLabel', 'Valor do imóvel');
    await fixture.whenStable();

    const input = fixture.nativeElement.querySelector(
      '[data-testid="price-input"]',
    ) as HTMLInputElement;
    const frame = input.parentElement as HTMLElement;
    const prefix = fixture.nativeElement.querySelector(
      '[data-testid="m3-numeric-prefix"]',
    ) as HTMLElement;

    expect(frame.className).toContain('terraco-m3-numeric-frame');
    expect(frame.className).toContain('rounded-sm');
    expect(frame.className).toContain('bg-surface-container-lowest');
    expect(frame.className).toContain('focus-within:border-border-control-focus');
    expect(frame.className).toContain('min-h-[44px]');
    expect(frame.className).toContain('motion-reduce:transition-none');
    expect(frame.className).not.toContain('shadow-chip');
    expect(frame.className).not.toContain('rounded-md');

    expect(prefix.textContent?.trim()).toBe('R$');
    expect(prefix.getAttribute('aria-hidden')).toBe('true');

    expect(input.value).toBe('895.000');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('aria-label')).toBe('Valor do imóvel');
    expect(input.className).not.toContain('focus:outline-none');
    expect(input.className).not.toContain('outline-none');
  });

  it('renders suffix slot, error border, aria-invalid, and aria-describedby when invalid', async () => {
    fixture.componentRef.setInput('suffix', 'anos');
    fixture.componentRef.setInput('value', '45');
    fixture.componentRef.setInput('invalid', true);
    fixture.componentRef.setInput('supportingText', 'Informe entre 10 e 35 anos');
    fixture.componentRef.setInput('describedBy', 'external-hint');
    await fixture.whenStable();

    const input = fixture.nativeElement.querySelector('#test-numeric') as HTMLInputElement;
    const frame = input.parentElement as HTMLElement;
    const suffix = fixture.nativeElement.querySelector(
      '[data-testid="m3-numeric-suffix"]',
    ) as HTMLElement;
    const supporting = fixture.nativeElement.querySelector(
      '[data-testid="m3-numeric-supporting"]',
    ) as HTMLElement;

    expect(suffix.textContent?.trim()).toBe('anos');
    expect(frame.className).toContain('border-error-fg');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('test-numeric-supporting external-hint');
    expect(supporting.id).toBe('test-numeric-supporting');
    expect(supporting.getAttribute('aria-live')).toBe('polite');
    expect(supporting.className).toContain('text-error-fg');
    expect(supporting.textContent?.trim()).toBe('Informe entre 10 e 35 anos');
  });
});

describe('createNumericFieldController', () => {
  it('formats numeric-only values, validates live range, and exposes clamped feedback on commit', () => {
    const modelValue = signal(30);
    const liveSpy = vi.fn<(val: number) => void>((val) => modelValue.set(val));
    const commitSpy = vi.fn<(clamped: number, parsed: number, changed: boolean) => void>(
      (clamped) => modelValue.set(clamped),
    );

    const controller = createNumericFieldController({
      source: () => modelValue(),
      format: (v) => String(Math.round(v)),
      parse: (raw) => {
        const digits = raw.replace(/\D+/g, '');
        return digits ? Number.parseInt(digits, 10) : null;
      },
      isLiveValid: (v) => v >= 10 && v <= 35,
      clamp: (v) => Math.min(35, Math.max(10, v)),
      onLiveApply: liveSpy,
      onCommitApply: commitSpy,
      formatRangeError: () => 'Informe entre 10 e 35 anos',
      formatClampedMessage: (clamped) => `Ajustado para ${clamped} anos (entre 10 e 35 anos).`,
    });

    expect(controller.displayed()).toBe('30');
    expect(controller.invalid()).toBe(false);
    expect(controller.supportingText()).toBeNull();

    // Focus keeps numeric-only value
    controller.onFocus();
    expect(controller.displayed()).toBe('30');

    // Out-of-range live input marks invalid and sets supporting text without mutating model
    const inputEl = document.createElement('input');
    inputEl.value = '45';
    controller.onInput({ target: inputEl } as unknown as Event);
    expect(controller.invalid()).toBe(true);
    expect(controller.supportingText()).toBe('Informe entre 10 e 35 anos');
    expect(modelValue()).toBe(30);

    // Commit clamps to 35 and announces clamped supporting text
    controller.onCommit({ target: inputEl } as unknown as Event);
    expect(modelValue()).toBe(35);
    expect(controller.displayed()).toBe('35');
    expect(inputEl.value).toBe('35');
    expect(controller.invalid()).toBe(true);
    expect(controller.supportingText()).toBe('Ajustado para 35 anos (entre 10 e 35 anos).');

    // Reset clears validation state
    controller.resetEditing();
    expect(controller.invalid()).toBe(false);
    expect(controller.supportingText()).toBeNull();
  });

  it('formats pt-BR integers and decimals without unit strings', () => {
    expect(formatIntegerPtBr(895_000)).toBe('895.000');
    expect(formatDecimalPtBr(10.5)).toBe('10,5');
    expect(formatDecimalPtBr(20)).toBe('20');
  });
});
