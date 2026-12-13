import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BAIRROS_BH, BairrosService } from '../../core';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent', () => {
  let fixture: ComponentFixture<LaunchExplorerComponent>;
  let component: LaunchExplorerComponent;
  let bairrosService: BairrosService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    bairrosService = TestBed.inject(BairrosService);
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

  it.each(['santa efigenia', 'Santa Efigênia', 'santa-efigenia'])(
    'matches neighborhood guide accent-insensitively for query "%s"',
    async (query) => {
      bairrosService.bairros.set([...BAIRROS_BH]);
      await fixture.whenStable();

      component.onSearchInputChange(query);
      await fixture.whenStable();

      expect(component.matchedBairroGuide()?.slug).toBe('santa-efigenia');
      expect(component.matchedBairroGuide()?.nome).toBe('Santa Efigênia');

      const guideLink = fixture.nativeElement.querySelector(
        'a[href="/bairros/santa-efigenia"]',
      ) as HTMLAnchorElement | null;
      expect(guideLink).not.toBeNull();
      expect(guideLink?.textContent).toContain('Ver guia completo do Santa Efigênia');
    },
  );

  it('omits neighborhood guides nav when bairros list is empty and renders it when populated', async () => {
    bairrosService.bairros.set([]);
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('nav[aria-label="Guias de bairros em BH"]'),
    ).toBeNull();

    bairrosService.bairros.set([...BAIRROS_BH]);
    await fixture.whenStable();

    const nav = fixture.nativeElement.querySelector(
      'nav[aria-label="Guias de bairros em BH"]',
    ) as HTMLElement | null;
    expect(nav).not.toBeNull();
    const links = Array.from(nav?.querySelectorAll('a') ?? []).map((a) => a.textContent?.trim());
    expect(links).toEqual(BAIRROS_BH.filter((b) => b.published !== false).map((b) => b.nome));
  });
});
