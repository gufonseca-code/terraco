import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchBankFinancingSimulatorComponent } from './launch-bank-financing-simulator.component';
import { LaunchDirectFlowSimulatorComponent } from './launch-direct-flow-simulator.component';
import { SimulatorPriceControlComponent } from './simulator-price-control.component';

function normalizeSpaces(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('SimulatorPriceControlComponent', () => {
  it('exposes formatted BRL aria-valuetext on the range input and updates when slider, numeric input, or preset changes', async () => {
    TestBed.configureTestingModule({
      imports: [SimulatorPriceControlComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(SimulatorPriceControlComponent);
    fixture.componentRef.setInput('value', 484676);
    fixture.componentRef.setInput('min', 400000);
    fixture.componentRef.setInput('max', 900000);
    fixture.componentRef.setInput('label', 'Valor do imóvel');
    fixture.componentRef.setInput('sliderId', 'simulator-property-value');
    fixture.componentRef.setInput('sliderAriaLabel', 'Ajustar valor do imóvel');
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const slider = host.querySelector<HTMLInputElement>('input[type="range"]');
    expect(slider).not.toBeNull();
    expect(normalizeSpaces(slider?.getAttribute('aria-valuetext'))).toBe('R$ 484.676');

    // Update via range slider input
    slider!.value = '620000';
    slider!.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(normalizeSpaces(slider?.getAttribute('aria-valuetext'))).toBe('R$ 620.000');

    // Update via preset chip click
    const presetButton = host.querySelector<HTMLButtonElement>(
      'button[data-testid^="simulator-price-preset-"]',
    );
    expect(presetButton).not.toBeNull();
    presetButton!.click();
    await fixture.whenStable();
    expect(slider?.getAttribute('aria-valuetext')).toBe(fixture.componentInstance.formattedValue());

    // Update via numeric input commit
    const numericInput = host.querySelector<HTMLInputElement>(
      '[data-testid="simulator-property-value-input"]',
    );
    expect(numericInput).not.toBeNull();
    numericInput!.value = '750000';
    numericInput!.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(normalizeSpaces(slider?.getAttribute('aria-valuetext'))).toBe('R$ 750.000');
  });

  it('exposes formatted BRL aria-valuetext in LaunchBankFinancingSimulatorComponent', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    TestBed.configureTestingModule({
      imports: [LaunchBankFinancingSimulatorComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(LaunchBankFinancingSimulatorComponent);
    fixture.componentRef.setInput('item', primeView);
    fixture.componentRef.setInput('propertyValue', 484676);
    fixture.componentRef.setInput('downPaymentPercent', 20);
    fixture.componentRef.setInput('fgtsAmount', 0);
    fixture.componentRef.setInput('termYears', 35);
    await fixture.whenStable();

    const slider = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    expect(slider).not.toBeNull();
    expect(normalizeSpaces(slider?.getAttribute('aria-valuetext'))).toBe('R$ 484.676');
  });

  it('exposes formatted BRL aria-valuetext in LaunchDirectFlowSimulatorComponent', async () => {
    const launchWithDirectFlow = LANCAMENTOS.find((item) => Boolean(item.fluxoDireto))!;
    const fluxo = launchWithDirectFlow.fluxoDireto!;
    TestBed.configureTestingModule({
      imports: [LaunchDirectFlowSimulatorComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(LaunchDirectFlowSimulatorComponent);
    fixture.componentRef.setInput('item', launchWithDirectFlow);
    fixture.componentRef.setInput('fluxo', fluxo);
    fixture.componentRef.setInput('directPropertyValue', fluxo.valorPadrao);
    fixture.componentRef.setInput('directPlanType', 'igual');
    fixture.componentRef.setInput('directTermMonths', fluxo.prazosMeses[0] ?? 120);
    fixture.componentRef.setInput('directInccRate', 0);
    await fixture.whenStable();

    const slider = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[type="range"]',
    );
    expect(slider).not.toBeNull();
    expect(normalizeSpaces(slider?.getAttribute('aria-valuetext'))).toMatch(/^R\$ [\d.]+$/);
  });
});
