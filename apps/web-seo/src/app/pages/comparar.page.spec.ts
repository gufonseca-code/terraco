import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { FavoritesService, STORAGE_KEY } from '../core/favorites.service';
import { CompararPageComponent } from './comparar.page';

describe('CompararPageComponent', () => {
  let queryParams$: BehaviorSubject<Record<string, string>>;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    queryParams$ = new BehaviorSubject<Record<string, string>>({});
  });

  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
  });

  function setup(initialQuery: Record<string, string> = {}) {
    queryParams$.next(initialQuery);

    TestBed.configureTestingModule({
      imports: [CompararPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams$.asObservable(),
            snapshot: {
              queryParamMap: convertToParamMap(initialQuery),
            },
          },
        },
      ],
    });

    // Override queryParamMap observable to emit ParamMaps
    const route = TestBed.inject(ActivatedRoute) as unknown as {
      queryParamMap: unknown;
      snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> };
    };
    const paramMapSubject = new BehaviorSubject(convertToParamMap(initialQuery));
    route.queryParamMap = paramMapSubject.asObservable();
    route.snapshot.queryParamMap = convertToParamMap(initialQuery);

    return {
      fixture: TestBed.createComponent(CompararPageComponent),
      favoritesService: TestBed.inject(FavoritesService),
      title: TestBed.inject(Title),
      meta: TestBed.inject(Meta),
      paramMapSubject,
    };
  }

  it('renders compared launches from ?imoveis= query parameter without localStorage and sets noindex + OG meta tags', async () => {
    const { fixture, title, meta } = setup({
      imoveis: 'prime-view,upside-square,slug-invalido,prime-view',
    });
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="comparar-col-prime-view"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="comparar-col-upside-square"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="comparar-empty-state"]')).toBeNull();

    // Dynamic SEO & Open Graph tags
    expect(title.getTitle()).toContain('Prime View');
    expect(title.getTitle()).toContain('Upside Square');
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, follow');
    expect(meta.getTag('property="og:title"')?.content).toContain('Prime View');
    expect(meta.getTag('property="og:title"')?.content).toContain('Upside Square');
    expect(meta.getTag('property="og:url"')?.content).toContain(
      '/comparar?imoveis=prime-view,upside-square',
    );
  });

  it('filters invalid ?imoveis= slugs and renders empty state with link to /lancamentos', async () => {
    const { fixture } = setup({ imoveis: 'invalido-1,invalido-2' });
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="comparar-table"]')).toBeNull();
    expect(host.querySelector('[data-testid="comparar-empty-state"]')).not.toBeNull();

    const cta = host.querySelector('[data-testid="comparar-empty-cta"]') as HTMLAnchorElement;
    expect(cta?.getAttribute('href')).toBe('/lancamentos');
  });

  it('falls back to local FavoritesService items when ?imoveis= is absent', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['prime-view', 'brumadinho-165']));
    const { fixture } = setup({});
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="comparar-col-prime-view"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="comparar-col-brumadinho-165"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="comparar-save-favorites"]')).toBeNull();
  });

  it('non-destructively merges shared launches into local favorites via Salvar nos meus favoritos', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['brumadinho-165']));
    const { fixture, favoritesService } = setup({ imoveis: 'prime-view,upside-square' });
    await fixture.whenStable();

    const saveBtn = fixture.nativeElement.querySelector(
      '[data-testid="comparar-save-favorites"]',
    ) as HTMLButtonElement;
    expect(saveBtn).not.toBeNull();
    expect(saveBtn.textContent).toContain('Salvar nos meus favoritos');

    saveBtn.click();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual(['brumadinho-165', 'prime-view', 'upside-square']);
    expect(saveBtn.disabled).toBe(true);
    expect(saveBtn.textContent).toContain('Salvo nos seus favoritos');
  });
});
