import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  AREA_DROPDOWN_OPTIONS,
  DELIVERY_DROPDOWN_OPTIONS,
  PARKING_DROPDOWN_OPTIONS,
  PRICE_DROPDOWN_OPTIONS,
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
      [tipologiaOptions]="tipologiaOptions"
      [selectedTipologiaValue]="selectedTipologia()"
      [priceOptions]="priceOptions"
      [selectedPriceValue]="selectedPrice()"
      [areaOptions]="areaOptions"
      [selectedAreaValue]="selectedArea()"
      [parkingOptions]="parkingOptions"
      [selectedParkingValue]="selectedParking()"
      [deliveryOptions]="deliveryOptions"
      [selectedDeliveryValue]="selectedDelivery()"
      (closed)="open.set(false)"
      (neighborhoodSelected)="selectedNeighborhood.set($event)"
      (tipologiaSelected)="selectedTipologia.set($event)"
      (priceSelected)="selectedPrice.set($event)"
      (areaSelected)="selectedArea.set($event)"
      (parkingSelected)="selectedParking.set($event)"
      (deliverySelected)="selectedDelivery.set($event)"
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
  readonly tipologiaOptions = TIPOLOGIA_DROPDOWN_OPTIONS;
  readonly selectedTipologia = signal('Todas');
  readonly priceOptions = PRICE_DROPDOWN_OPTIONS;
  readonly selectedPrice = signal('todos');
  readonly areaOptions = AREA_DROPDOWN_OPTIONS;
  readonly selectedArea = signal('todas');
  readonly parkingOptions = PARKING_DROPDOWN_OPTIONS;
  readonly selectedParking = signal('todas');
  readonly deliveryOptions = DELIVERY_DROPDOWN_OPTIONS;
  readonly selectedDelivery = signal('todas');
  readonly clearCount = signal(0);
}

describe('MobileFilterSheetComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MobileFilterSheetHostComponent],
      providers: [provideZonelessChangeDetection()],
    });
  });

  it('opens with showModal(), renders all 6 filter facets, updates live CTA count, and restores focus to opener on close', async () => {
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
      expect(legends).toEqual(['Bairro', 'Tipologia', 'Preço', 'Metragem', 'Vagas', 'Entrega']);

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

      const applyBtn = dialog.querySelector<HTMLButtonElement>(
        '[data-testid="mobile-filters-apply"]',
      )!;
      expect(applyBtn.textContent?.trim()).toBe('Ver 4 lançamentos');

      // Select a neighborhood chip inside the sheet
      const estorilBtn = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find(
        (btn) => btn.textContent?.trim() === 'Estoril',
      );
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

  it('uses M3 bottom sheet styling, decorative drag handle, contrasting close button, and safe-area footer padding', async () => {
    const fixture = TestBed.createComponent(MobileFilterSheetHostComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      await fixture.whenStable();
      const dialog = hostEl.querySelector<HTMLDialogElement>('dialog#mobile-filters-sheet')!;
      dialog.showModal = vi.fn(() => dialog.setAttribute('open', '')) as unknown as () => void;
      dialog.close = vi.fn(() => dialog.removeAttribute('open')) as unknown as () => void;

      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      expect(dialog.classList.contains('terraco-bottom-sheet')).toBe(true);
      expect(dialog.classList.contains('terraco-modal-dialog')).toBe(false);
      expect(dialog.classList.contains('bg-canvas')).toBe(true);
      expect(dialog.classList.contains('bg-elevated')).toBe(false);
      expect(dialog.classList.contains('border-t')).toBe(true);
      expect(dialog.classList.contains('border')).toBe(false);

      const handle = dialog.querySelector<HTMLElement>('[aria-hidden="true"].h-1.w-8.rounded-pill');
      expect(handle).not.toBeNull();
      const header = dialog.querySelector('header');
      expect(header).not.toBeNull();
      expect(
        Boolean(
          handle &&
          header &&
          handle.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ).toBe(true);

      const closeBtn = dialog.querySelector<HTMLButtonElement>(
        'button[aria-label="Fechar filtros"]',
      )!;
      expect(closeBtn.classList.contains('bg-surface')).toBe(true);

      const footer = dialog.querySelector('footer')!;
      expect(footer.className).toContain('pb-[calc(1rem+env(safe-area-inset-bottom,0px))]');
    } finally {
      hostEl.remove();
    }
  });
});
