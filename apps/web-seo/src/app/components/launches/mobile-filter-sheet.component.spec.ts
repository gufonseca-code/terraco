import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { type LancamentoAmenitySlug } from '../../core/lancamentos.helpers';
import {
  AMENITY_PRESETS,
  AREA_DROPDOWN_OPTIONS,
  BATHROOMS_DROPDOWN_OPTIONS,
  DELIVERY_DROPDOWN_OPTIONS,
  OBJETIVO_PRESETS,
  PARKING_DROPDOWN_OPTIONS,
  PRICE_MAX_RANGE_OPTIONS,
  PRICE_MIN_DROPDOWN_OPTIONS,
  STAGE_DROPDOWN_OPTIONS,
  SUITES_DROPDOWN_OPTIONS,
  TIPOLOGIA_DROPDOWN_OPTIONS,
} from './launch-explorer-presets.helpers';
import { MobileFilterSheetComponent } from './mobile-filter-sheet.component';

@Component({
  imports: [MobileFilterSheetComponent],
  template: `
    <button #opener type="button" (click)="open.set(true)">Filtros</button>
    <app-mobile-filter-sheet
      [isOpen]="open()"
      [openerElement]="opener"
      [resultCount]="resultCount()"
      [activeFilterCount]="activeFilterCount()"
      [neighborhoodOptions]="neighborhoodOptions"
      [selectedNeighborhoodValue]="selectedNeighborhood()"
      [objetivoOptions]="objetivoOptions"
      [selectedObjetivoValue]="selectedObjetivo()"
      [stageOptions]="stageOptions"
      [selectedStageValue]="selectedStage()"
      [tipologiaOptions]="tipologiaOptions"
      [selectedTipologiaValue]="selectedTipologia()"
      [minPriceOptions]="minPriceOptions"
      [selectedMinPriceValue]="selectedMinPrice()"
      [priceOptions]="priceOptions"
      [selectedPriceValue]="selectedPrice()"
      [areaOptions]="areaOptions"
      [selectedAreaValue]="selectedArea()"
      [suitesOptions]="suitesOptions"
      [selectedSuitesValue]="selectedSuites()"
      [bathroomsOptions]="bathroomsOptions"
      [selectedBathroomsValue]="selectedBathrooms()"
      [parkingOptions]="parkingOptions"
      [selectedParkingValue]="selectedParking()"
      [deliveryOptions]="deliveryOptions"
      [selectedDeliveryValue]="selectedDelivery()"
      [amenityOptions]="amenityOptions"
      [selectedAmenities]="selectedAmenities()"
      (closed)="open.set(false)"
      (neighborhoodSelected)="selectedNeighborhood.set($event)"
      (objetivoSelected)="selectedObjetivo.set($event)"
      (stageSelected)="selectedStage.set($event)"
      (tipologiaSelected)="selectedTipologia.set($event)"
      (minPriceSelected)="selectedMinPrice.set($event)"
      (priceSelected)="selectedPrice.set($event)"
      (areaSelected)="selectedArea.set($event)"
      (suitesSelected)="selectedSuites.set($event)"
      (bathroomsSelected)="selectedBathrooms.set($event)"
      (parkingSelected)="selectedParking.set($event)"
      (deliverySelected)="selectedDelivery.set($event)"
      (amenityToggled)="toggleAmenity($event)"
      (clearFiltersRequested)="clearCount.update((n) => n + 1)"
    />
  `,
})
class MobileFilterSheetHostComponent {
  readonly open = signal(false);
  readonly resultCount = signal(4);
  readonly activeFilterCount = signal(0);
  readonly neighborhoodOptions = [
    { value: 'Todos', label: 'Todos os bairros' },
    { value: 'Estoril', label: 'Estoril' },
    { value: 'Prado', label: 'Prado' },
  ];
  readonly selectedNeighborhood = signal('Todos');
  readonly objetivoOptions = OBJETIVO_PRESETS;
  readonly selectedObjetivo = signal('todos');
  readonly stageOptions = STAGE_DROPDOWN_OPTIONS;
  readonly selectedStage = signal('todos');
  readonly tipologiaOptions = TIPOLOGIA_DROPDOWN_OPTIONS;
  readonly selectedTipologia = signal('Todas');
  readonly minPriceOptions = PRICE_MIN_DROPDOWN_OPTIONS;
  readonly selectedMinPrice = signal('todos');
  readonly priceOptions = PRICE_MAX_RANGE_OPTIONS;
  readonly selectedPrice = signal('todos');
  readonly areaOptions = AREA_DROPDOWN_OPTIONS;
  readonly selectedArea = signal('todas');
  readonly suitesOptions = SUITES_DROPDOWN_OPTIONS;
  readonly selectedSuites = signal('todas');
  readonly bathroomsOptions = BATHROOMS_DROPDOWN_OPTIONS;
  readonly selectedBathrooms = signal('todos');
  readonly parkingOptions = PARKING_DROPDOWN_OPTIONS;
  readonly selectedParking = signal('todas');
  readonly deliveryOptions = DELIVERY_DROPDOWN_OPTIONS;
  readonly selectedDelivery = signal('todas');
  readonly amenityOptions = AMENITY_PRESETS;
  readonly selectedAmenities = signal<readonly LancamentoAmenitySlug[]>([]);
  readonly clearCount = signal(0);

  toggleAmenity(slug: LancamentoAmenitySlug): void {
    this.selectedAmenities.update((current) =>
      current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug],
    );
  }
}

describe('MobileFilterSheetComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MobileFilterSheetHostComponent],
      providers: [provideZonelessChangeDetection()],
    });
  });

  it('opens with showModal(), renders all 11 filter facets, updates live CTA count, and restores focus to opener on close', async () => {
    const fixture = TestBed.createComponent(MobileFilterSheetHostComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      await fixture.whenStable();
      const opener = hostEl.querySelector<HTMLButtonElement>('button')!;
      const dialog = hostEl.querySelector<HTMLDialogElement>('dialog#mobile-filters-sheet')!;

      const showModalSpy = vi.fn(() => dialog.setAttribute('open', ''));
      const closeSpy = vi.fn(() => dialog.removeAttribute('open'));
      dialog.showModal = showModalSpy as unknown as () => void;
      dialog.close = closeSpy as unknown as () => void;

      opener.focus();
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      expect(showModalSpy).toHaveBeenCalledTimes(1);
      const legends = Array.from(dialog.querySelectorAll('legend')).map((el) =>
        el.textContent?.trim(),
      );
      expect(legends).toEqual([
        'Bairro',
        'Objetivo',
        'Estágio',
        'Tipologia',
        'Preço',
        'Metragem',
        'Suítes',
        'Banheiros',
        'Vagas',
        'Entrega',
        'Lazer e comodidades',
      ]);

      const parkingFieldset = Array.from(dialog.querySelectorAll('fieldset')).find(
        (fs) => fs.querySelector('legend')?.textContent?.trim() === 'Vagas',
      );
      const parkingLabels = Array.from(
        parkingFieldset?.querySelectorAll<HTMLButtonElement>('button') ?? [],
      ).map((btn) => btn.textContent?.trim());
      expect(parkingLabels).toEqual([
        'Qualquer vaga',
        'Vaga inclusa',
        'Vaga inclusa ou opcional',
        '2 ou mais vagas',
      ]);

      const optionalParkingBtn = Array.from(
        parkingFieldset?.querySelectorAll<HTMLButtonElement>('button') ?? [],
      ).find((btn) => btn.textContent?.trim() === 'Vaga inclusa ou opcional');
      optionalParkingBtn?.click();
      await fixture.whenStable();
      expect(fixture.componentInstance.selectedParking()).toBe('com-vaga-ou-opcional');

      // Select Objetivo, Estágio, Suítes, Banheiros, and Lazer e comodidades
      const findButton = (label: string) =>
        Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find(
          (btn) => btn.textContent?.trim() === label,
        );

      findButton('Dar um upgrade')?.click();
      findButton('Pré-lançamento')?.click();
      findButton('1+ suíte')?.click();
      findButton('2+ banheiros')?.click();
      findButton('Piscina')?.click();
      findButton('Academia')?.click();
      await fixture.whenStable();

      expect(fixture.componentInstance.selectedObjetivo()).toBe('Dar um upgrade');
      expect(fixture.componentInstance.selectedStage()).toBe('pre-lancamento');
      expect(fixture.componentInstance.selectedSuites()).toBe('1');
      expect(fixture.componentInstance.selectedBathrooms()).toBe('2');
      expect(fixture.componentInstance.selectedAmenities()).toEqual(['piscina', 'academia']);

      const applyBtn = dialog.querySelector<HTMLButtonElement>(
        '[data-testid="mobile-filters-apply"]',
      )!;
      expect(applyBtn.textContent?.trim()).toBe('Ver 4 lançamentos');

      // Select a neighborhood chip inside the sheet
      const estorilBtn = findButton('Estoril');
      expect(estorilBtn).toBeDefined();
      estorilBtn?.click();
      fixture.componentInstance.resultCount.set(1);
      fixture.componentInstance.activeFilterCount.set(1);
      await fixture.whenStable();

      expect(fixture.componentInstance.selectedNeighborhood()).toBe('Estoril');
      expect(applyBtn.textContent?.trim()).toBe('Ver 1 lançamento');

      // Clear button becomes enabled and emits clearFiltersRequested
      const clearBtn = dialog.querySelector<HTMLButtonElement>(
        '[data-testid="mobile-filters-clear"]',
      )!;
      expect(clearBtn.disabled).toBe(false);
      clearBtn.click();
      await fixture.whenStable();
      expect(fixture.componentInstance.clearCount()).toBe(1);

      // Trap Tab focus from last focusable element back to first focusable element
      applyBtn.focus();
      const tabEvent = new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
      });
      dialog.dispatchEvent(tabEvent);
      expect(tabEvent.defaultPrevented).toBe(true);
      const closeBtn = dialog.querySelector<HTMLButtonElement>(
        'button[aria-label="Fechar filtros"]',
      )!;
      expect(document.activeElement).toBe(closeBtn);

      // Closing restores focus to opener
      applyBtn.click();
      await fixture.whenStable();
      expect(closeSpy).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(opener);
    } finally {
      hostEl.remove();
    }
  });
});
