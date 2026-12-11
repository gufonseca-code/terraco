import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  FavoritesService,
  type Lancamento,
  LiveAnnouncerService,
  MAX_COMPARISON_SLUGS,
  SeoService,
  STORAGE_KEY,
  toLancamentoSummary,
} from '../core';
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

  it('adds an unselected catalog launch via the inline picker and announces the addition', async () => {
    const router = TestBed.inject(Router);
    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    const catalogSummaries = LANCAMENTOS.map((item) => toLancamentoSummary(item));

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view,horizon');
    fixture.componentRef.setInput('comparisonLaunches', [primeView, horizon]);
    fixture.componentRef.setInput('lancamentos', catalogSummaries);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector(
      '[data-testid="comparar-inline-picker-select"]',
    ) as HTMLSelectElement | null;
    const addButton = host.querySelector(
      '[data-testid="comparar-inline-picker-add"]',
    ) as HTMLButtonElement | null;

    expect(select).not.toBeNull();
    expect(addButton?.disabled).toBe(true);
    const optionValues = Array.from(select?.options ?? []).map((opt) => opt.value);
    expect(optionValues).not.toContain('prime-view');
    expect(optionValues).not.toContain('horizon');
    expect(optionValues).toContain('brumadinho-165');

    select!.value = brumadinho.slug;
    select!.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(addButton?.disabled).toBe(false);
    addButton?.click();
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/comparar'], {
      queryParams: { comparar: 'prime-view,horizon,brumadinho-165' },
      replaceUrl: true,
    });
    expect(announceSpy).toHaveBeenCalledWith(`${brumadinho.nome} adicionado ao comparativo.`);
  });

  it('renders an inline picker inside the empty state while keeping the catalog link', async () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const catalogSummaries = LANCAMENTOS.map((item) => toLancamentoSummary(item));

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', undefined);
    fixture.componentRef.setInput('comparisonLaunches', []);
    fixture.componentRef.setInput('lancamentos', catalogSummaries);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector(
      '[data-testid="comparar-empty-picker-select"]',
    ) as HTMLSelectElement | null;
    const addButton = host.querySelector(
      '[data-testid="comparar-empty-picker-add"]',
    ) as HTMLButtonElement | null;
    const catalogLink = host.querySelector(
      '[data-testid="comparar-empty-catalog-link"]',
    ) as HTMLAnchorElement | null;

    expect(select).not.toBeNull();
    expect(catalogLink?.getAttribute('href')).toBe('/lancamentos');

    select!.value = primeView.slug;
    select!.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    addButton?.click();
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/comparar'], {
      queryParams: { comparar: primeView.slug },
      replaceUrl: true,
    });
  });

  it('hides the inline picker and blocks additions once MAX_COMPARISON_SLUGS (6) launches are selected', async () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const sixLaunches: Lancamento[] = Array.from({ length: MAX_COMPARISON_SLUGS }, (_, idx) => ({
      ...primeView,
      slug: `launch-${idx + 1}`,
      nome: `Launch ${idx + 1}`,
    }));
    const extraCatalog = [
      ...sixLaunches.map((item) => toLancamentoSummary(item)),
      toLancamentoSummary({
        ...horizon,
        slug: 'launch-7',
        nome: 'Launch 7',
      }),
    ];

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', sixLaunches.map((item) => item.slug).join(','));
    fixture.componentRef.setInput('comparisonLaunches', sixLaunches);
    fixture.componentRef.setInput('lancamentos', extraCatalog);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="comparar-inline-picker"]')).toBeNull();

    fixture.componentInstance.onAddLaunch('launch-7');
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('moves focus to the next remove button when removing the first launch', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view,horizon,brumadinho-165');
    fixture.componentRef.setInput('comparisonLaunches', [primeView, horizon, brumadinho]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const firstRemoveButton = host.querySelector(
      `button[aria-label="Remover ${primeView.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    firstRemoveButton.focus();
    firstRemoveButton.click();

    fixture.componentRef.setInput('comparar', 'horizon,brumadinho-165');
    fixture.componentRef.setInput('comparisonLaunches', [horizon, brumadinho]);
    await fixture.whenStable();

    const nextRemoveButton = host.querySelector(
      `button[aria-label="Remover ${horizon.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(nextRemoveButton);
  });

  it('moves focus to the previous remove button when removing the last launch in a multi-item list', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view,horizon');
    fixture.componentRef.setInput('comparisonLaunches', [primeView, horizon]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const lastRemoveButton = host.querySelector(
      `button[aria-label="Remover ${horizon.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    lastRemoveButton.focus();
    lastRemoveButton.click();

    fixture.componentRef.setInput('comparar', 'prime-view');
    fixture.componentRef.setInput('comparisonLaunches', [primeView]);
    await fixture.whenStable();

    const previousRemoveButton = host.querySelector(
      `button[aria-label="Remover ${primeView.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(previousRemoveButton);
  });

  it('moves focus to the empty-state picker when removing the final launch and catalog items exist', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const catalogSummaries = LANCAMENTOS.map((item) => toLancamentoSummary(item));

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view');
    fixture.componentRef.setInput('comparisonLaunches', [primeView]);
    fixture.componentRef.setInput('lancamentos', catalogSummaries);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const removeButton = host.querySelector(
      `button[aria-label="Remover ${primeView.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    removeButton.focus();
    removeButton.click();

    fixture.componentRef.setInput('comparar', undefined);
    fixture.componentRef.setInput('comparisonLaunches', []);
    await fixture.whenStable();

    const emptyPickerSelect = host.querySelector(
      '#comparar-empty-picker-select',
    ) as HTMLSelectElement | null;
    expect(emptyPickerSelect).not.toBeNull();
    expect(document.activeElement).toBe(emptyPickerSelect);
  });

  it('moves focus to the empty-state catalog link when removing the final launch without picker options', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view');
    fixture.componentRef.setInput('comparisonLaunches', [primeView]);
    fixture.componentRef.setInput('lancamentos', []);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const removeButton = host.querySelector(
      `button[aria-label="Remover ${primeView.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    removeButton.focus();
    removeButton.click();

    fixture.componentRef.setInput('comparar', undefined);
    fixture.componentRef.setInput('comparisonLaunches', []);
    await fixture.whenStable();

    const catalogLink = host.querySelector(
      '[data-testid="comparar-empty-catalog-link"]',
    ) as HTMLAnchorElement | null;
    expect(catalogLink).not.toBeNull();
    expect(document.activeElement).toBe(catalogLink);
  });

  it('clears pending removal focus state if router navigation is cancelled or rejects', async () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(false);

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view,horizon');
    fixture.componentRef.setInput('comparisonLaunches', [primeView, horizon]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const saveButton = host.querySelector(
      '[data-testid="comparar-save-favorites"]',
    ) as HTMLButtonElement;
    const firstRemoveButton = host.querySelector(
      `button[aria-label="Remover ${primeView.nome} do comparativo"]`,
    ) as HTMLButtonElement;

    firstRemoveButton.click();
    await Promise.resolve();
    saveButton.focus();

    fixture.componentRef.setInput('comparar', 'horizon');
    fixture.componentRef.setInput('comparisonLaunches', [horizon]);
    await fixture.whenStable();

    expect(document.activeElement).toBe(saveButton);

    navigateSpy.mockRejectedValueOnce(new Error('Navigation failed'));
    const lastRemoveButton = host.querySelector(
      `button[aria-label="Remover ${horizon.nome} do comparativo"]`,
    ) as HTMLButtonElement;
    lastRemoveButton.click();
    await Promise.resolve();
    saveButton.focus();

    fixture.componentRef.setInput('comparar', undefined);
    fixture.componentRef.setInput('comparisonLaunches', []);
    await fixture.whenStable();

    const emptyCatalogLink = host.querySelector(
      '[data-testid="comparar-empty-catalog-link"]',
    ) as HTMLAnchorElement | null;
    expect(document.activeElement).not.toBe(emptyCatalogLink);
  });

  it('preserves global :focus-visible outlines on both comparison launch pickers', async () => {
    const catalogSummaries = LANCAMENTOS.map((item) => toLancamentoSummary(item));

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'prime-view');
    fixture.componentRef.setInput('comparisonLaunches', [primeView]);
    fixture.componentRef.setInput('lancamentos', catalogSummaries);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const inlinePicker = host.querySelector(
      '#comparar-inline-picker-select',
    ) as HTMLSelectElement | null;
    expect(inlinePicker).not.toBeNull();
    expect(inlinePicker?.classList.contains('focus:outline-none')).toBe(false);
    expect(inlinePicker?.classList.contains('focus:border-brand')).toBe(true);

    fixture.componentRef.setInput('comparar', undefined);
    fixture.componentRef.setInput('comparisonLaunches', []);
    await fixture.whenStable();

    const emptyPicker = host.querySelector(
      '#comparar-empty-picker-select',
    ) as HTMLSelectElement | null;
    expect(emptyPicker).not.toBeNull();
    expect(emptyPicker?.classList.contains('focus:outline-none')).toBe(false);
    expect(emptyPicker?.classList.contains('focus:border-brand')).toBe(true);
  });
});
