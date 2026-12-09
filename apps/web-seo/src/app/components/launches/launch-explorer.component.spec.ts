import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent', () => {
  let fixture: ComponentFixture<LaunchExplorerComponent>;
  let component: LaunchExplorerComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(LaunchExplorerComponent);
    component = fixture.componentInstance;
  });

  it('updates search query and active state on search input change', async () => {
    await fixture.whenStable();
    expect(component.hasActiveFilters()).toBe(false);

    component.onSearchInputChange('Estoril');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Estoril');
    expect(component.searchQuery()).toBe('Estoril');
    expect(component.hasActiveFilters()).toBe(true);
  });

  it('resets all filters when clearFilters is called', async () => {
    await fixture.whenStable();
    component.onSearchInputChange('Estoril');
    component.selectTipologia('2 quartos');
    await fixture.whenStable();

    expect(component.hasActiveFilters()).toBe(true);

    component.clearFilters();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(component.hasActiveFilters()).toBe(false);
  });

  it('renders a distinct neighborhood guides nav landmark for the catalog placement', async () => {
    await fixture.whenStable();
    const nav = fixture.nativeElement.querySelector(
      'app-neighborhood-guides-nav nav',
    ) as HTMLElement | null;
    expect(nav).not.toBeNull();
    expect(nav?.getAttribute('aria-label')).toBe('Guias de bairros no catálogo');
  });

  it('moves focus into neighborhood listbox on Enter/Space/ArrowDown and restores trigger focus on selection and Escape', async () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector<HTMLButtonElement>(
        'button[aria-controls="bairro-filter-listbox"]',
      )!;
      expect(trigger).not.toBeNull();

      // Open with Enter
      trigger.focus();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(true);
      const listbox = hostEl.querySelector<HTMLElement>('#bairro-filter-listbox')!;
      expect(listbox.contains(document.activeElement)).toBe(true);

      // Select an option -> closes menu and returns focus to trigger
      component.selectNeighborhoodOption('Estoril');
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);

      // Open with Space and close with Escape -> returns focus to trigger
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(true);
      const reopenedListbox = hostEl.querySelector<HTMLElement>('#bairro-filter-listbox')!;
      expect(reopenedListbox.contains(document.activeElement)).toBe(true);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
    } finally {
      hostEl.remove();
    }
  });

  it('moves focus into tipologia listbox on keyboard activation and restores trigger focus on selection', async () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector<HTMLButtonElement>(
        'button[aria-controls="tipologia-filter-listbox"]',
      )!;
      expect(trigger).not.toBeNull();

      // Open via ArrowUp
      trigger.focus();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await fixture.whenStable();

      expect(component.tipologiaMenuOpen()).toBe(true);
      const listbox = hostEl.querySelector<HTMLElement>('#tipologia-filter-listbox')!;
      expect(listbox.contains(document.activeElement)).toBe(true);

      // Select an option -> closes menu and returns focus to trigger
      component.selectTipologiaOption('2 quartos');
      await fixture.whenStable();

      expect(component.tipologiaMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
    } finally {
      hostEl.remove();
    }
  });
});
