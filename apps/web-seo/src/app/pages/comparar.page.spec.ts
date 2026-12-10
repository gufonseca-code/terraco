import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { FavoritesService, SeoService, STORAGE_KEY } from '../core';
import { LANCAMENTOS } from '../core/lancamentos.data';
import { CompararPageComponent } from './comparar.page';

describe('CompararPageComponent', () => {
  const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
  const horizon = LANCAMENTOS.find((item) => item.slug === 'horizon')!;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [CompararPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: 'comparar', component: CompararPageComponent },
          { path: 'lancamentos', component: CompararPageComponent },
          { path: 'lancamentos/:slug', component: CompararPageComponent },
        ]),
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('renders a semantic comparison table with specs, links, and updates SEO metadata', async () => {
    const seoService = TestBed.inject(SeoService);
    const metaSpy = vi.spyOn(seoService, 'updateComparisonMeta');

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view,horizon');
    fixture.componentRef.setInput('comparisonLaunches', [primeView, horizon]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const table = host.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.textContent).toContain(primeView.nome);
    expect(table?.textContent).toContain(horizon.nome);
    expect(table?.textContent).toContain(primeView.bairro);
    expect(table?.textContent).toContain(horizon.bairro);
    expect(host.querySelector('a[href="/lancamentos/prime-view"]')).not.toBeNull();
    expect(host.querySelector('a[href="/lancamentos/horizon"]')).not.toBeNull();
    expect(metaSpy).toHaveBeenCalledWith([primeView, horizon], ['prime-view', 'horizon']);
  });

  it('shows a notice when some requested slugs are unavailable while rendering valid launches', async () => {
    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view,slug-inexistente');
    fixture.componentRef.setInput('comparisonLaunches', [primeView]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('table')).not.toBeNull();
    expect(host.querySelector('[data-testid="comparar-missing-notice"]')?.textContent).toContain(
      '1 empreendimento deste link não está mais disponível',
    );
  });

  it('renders an empty state with a link back to /lancamentos when no valid launches remain', async () => {
    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'slug-inexistente');
    fixture.componentRef.setInput('comparisonLaunches', []);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelector('[data-testid="comparar-empty-state"]')).not.toBeNull();
    const link = host.querySelector(
      '[data-testid="comparar-empty-catalog-link"]',
    ) as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('/lancamentos');
  });

  it('saves compared launches to favorites and removes an item by updating the query param', async () => {
    const favoritesService = TestBed.inject(FavoritesService);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view,horizon');
    fixture.componentRef.setInput('comparisonLaunches', [primeView, horizon]);
    await fixture.whenStable();

    const saveButton = fixture.nativeElement.querySelector(
      '[data-testid="comparar-save-favorites"]',
    ) as HTMLButtonElement;
    saveButton.click();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual(['prime-view', 'horizon']);

    const removeButton = fixture.nativeElement.querySelector(
      `button[aria-label="Remover ${primeView.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    removeButton.click();

    expect(navigateSpy).toHaveBeenCalledWith(['/comparar'], {
      queryParams: { comparar: 'horizon' },
      replaceUrl: true,
    });
  });
});
