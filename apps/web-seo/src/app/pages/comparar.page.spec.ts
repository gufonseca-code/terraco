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

  it('shows a primary saved-favorites recovery button on empty /comparar without query params and loads all saved launches in one click', async () => {
    const favoritesService = TestBed.inject(FavoritesService);
    const router = TestBed.inject(Router);
    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');

    favoritesService.addMany(['prime-view', 'upside-square', 'horizon']);

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', undefined);
    fixture.componentRef.setInput('comparisonLaunches', []);
    fixture.componentRef.setInput(
      'lancamentos',
      LANCAMENTOS.map((item) => toLancamentoSummary(item)),
    );
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const recoveryBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="comparar-load-favorites"]',
    );
    expect(recoveryBtn).not.toBeNull();
    expect(recoveryBtn?.textContent?.trim()).toBe('Carregar seus 3 favoritos salvos');

    recoveryBtn?.click();
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/comparar'], {
      queryParams: { comparar: 'prime-view,upside-square,horizon' },
      replaceUrl: true,
    });
    expect(announceSpy).toHaveBeenCalledWith('3 favoritos salvos carregados no comparativo.');
    expect(favoritesService.favorites()).toEqual(['prime-view', 'upside-square', 'horizon']);
  });

  it('hides the saved-favorites recovery button when invalid query params were requested', async () => {
    const favoritesService = TestBed.inject(FavoritesService);
    favoritesService.addMany(['prime-view', 'horizon']);

    const fixture = TestBed.createComponent(CompararPageComponent);
    fixture.componentRef.setInput('comparar', 'slug-inexistente');
    fixture.componentRef.setInput('comparisonLaunches', []);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="comparar-load-favorites"]')).toBeNull();
  });

  it('copies the comparison URL directly on first click of Copiar link without opening a share menu', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: { writeText: clipboardWriteMock },
    });

    try {
      const fixture = TestBed.createComponent(CompararPageComponent);
      fixture.componentRef.setInput('comparar', 'prime-view,horizon');
      fixture.componentRef.setInput('comparisonLaunches', [primeView, horizon]);
      await fixture.whenStable();

      const host = fixture.nativeElement as HTMLElement;
      const copyButton = host.querySelector<HTMLButtonElement>('app-share-button button');
      expect(copyButton).not.toBeNull();
      expect(copyButton?.textContent?.trim()).toBe('Copiar link');
      expect(copyButton?.getAttribute('aria-haspopup')).toBeNull();

      copyButton?.click();
      await Promise.resolve();
      await Promise.resolve();
      fixture.detectChanges();

      expect(clipboardWriteMock).toHaveBeenCalledTimes(1);
      expect(clipboardWriteMock).toHaveBeenCalledWith(
        expect.stringContaining('/comparar?comparar=prime-view,horizon'),
      );
      expect(host.querySelector('[role="menu"]')).toBeNull();
      expect(copyButton?.textContent?.trim()).toBe('Link copiado');
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, 'clipboard', originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });
});
