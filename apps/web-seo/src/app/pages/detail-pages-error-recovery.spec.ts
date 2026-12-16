import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { ErrorHandler, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { BairroDetailPageComponent } from './bairro-detail.page';
import { BairrosPageComponent } from './bairros.page';
import { LancamentoDetailPageComponent } from './lancamento-detail.page';

describe('Detail & list pages loading skeletons and @boundary error recovery', () => {
  const createSeoSpy = () => ({
    updateBairroMeta: vi.fn(),
    clearBairroJsonLd: vi.fn(),
    updateBairrosIndexMeta: vi.fn(),
    updateLancamentoDetailMeta: vi.fn(),
    updateNotFoundMeta: vi.fn(),
  });

  it('BairroDetailPageComponent shows BairroDetailSkeletonComponent while loading and guards updateNotFoundMeta()', async () => {
    const isLoadingDetail = signal(true);
    const bairros = signal<BairroGuide[]>([]);
    const seoSpy = createSeoSpy();

    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SeoService, useValue: seoSpy },
        {
          provide: BairrosService,
          useValue: {
            bairros,
            isLoadingDetail,
            getBySlug: () => undefined,
            loadBySlug: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([]),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', 'novo-bairro-firestore');
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-bairro-detail-skeleton')).not.toBeNull();
    expect(host.querySelector('app-not-found-page')).toBeNull();
    expect(seoSpy.updateNotFoundMeta).not.toHaveBeenCalled();

    // Once loading finishes with no document, 404 renders and meta updates.
    isLoadingDetail.set(false);
    await fixture.whenStable();

    expect(host.querySelector('app-bairro-detail-skeleton')).toBeNull();
    expect(host.querySelector('app-not-found-page')).not.toBeNull();
    expect(seoSpy.updateNotFoundMeta).toHaveBeenCalled();
  });

  it('LancamentoDetailPageComponent shows LaunchDetailSkeletonComponent while loading and guards updateNotFoundMeta()', async () => {
    const isLoadingDetail = signal(true);
    const seoSpy = createSeoSpy();

    TestBed.configureTestingModule({
      imports: [LancamentoDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SeoService, useValue: seoSpy },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([]),
            isLoadingDetail,
            getBySlug: () => undefined,
            loadBySlug: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(LancamentoDetailPageComponent);
    fixture.componentRef.setInput('slug', 'novo-lancamento-firestore');
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-launch-detail-skeleton')).not.toBeNull();
    expect(host.querySelector('app-not-found-page')).toBeNull();
    expect(seoSpy.updateNotFoundMeta).not.toHaveBeenCalled();

    isLoadingDetail.set(false);
    await fixture.whenStable();

    expect(host.querySelector('app-launch-detail-skeleton')).toBeNull();
    expect(host.querySelector('app-not-found-page')).not.toBeNull();
    expect(seoSpy.updateNotFoundMeta).toHaveBeenCalled();
  });

  it('BairroDetailPageComponent renders ErrorStateComponent with a single navbar/footer when @boundary catches an error and recovers on retry', async () => {
    const isLoadingDetail = signal(false);
    const validBairro: BairroGuide = BAIRROS_BH[0];
    // Getter on `mobilidade` throws only when rendered inside @boundary (not in effect/JSON-LD).
    let shouldThrow = true;
    const flakyBairro: BairroGuide = {
      ...validBairro,
      get mobilidade(): string {
        if (shouldThrow) {
          throw new Error('Simulated bairro render failure');
        }
        return validBairro.mobilidade;
      },
    };
    const currentBairro = signal<BairroGuide>(flakyBairro);
    const loadBySlug = vi.fn().mockResolvedValue(validBairro);
    const seoSpy = createSeoSpy();

    const handleError = vi.fn();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
        { provide: ErrorHandler, useValue: { handleError } },
        { provide: SeoService, useValue: seoSpy },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal(BAIRROS_BH),
            isLoadingDetail,
            getBySlug: () => currentBairro(),
            loadBySlug,
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', validBairro.slug);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-navbar').length).toBe(1);
    expect(host.querySelectorAll('main').length).toBe(1);
    expect(host.querySelectorAll('app-footer').length).toBe(1);
    expect(host.querySelector('app-not-found-page')).toBeNull();
    expect(host.querySelector('app-error-state')).not.toBeNull();

    // Fix data and click retry to confirm recovery
    shouldThrow = false;
    currentBairro.set(validBairro);
    const retryButton = host.querySelector('app-error-state button') as HTMLButtonElement | null;
    expect(retryButton).not.toBeNull();
    retryButton?.click();
    await fixture.whenStable();

    expect(loadBySlug).toHaveBeenCalledWith(validBairro.slug);
    expect(handleError.mock.calls.map((c) => String(c[0]))).toEqual([
      'Error: Simulated bairro render failure',
    ]);
    expect(host.querySelector('app-error-state')).toBeNull();
    expect(host.querySelector('#bairro-heading')?.textContent).toContain(validBairro.nome);
    expect(host.querySelector('figure img')).not.toBeNull();
  });

  it.each(BAIRROS_BH)(
    'BairroDetailPageComponent renders hero image for $slug without triggering app-error-state or NG02952',
    async (bairro) => {
      const handleError = vi.fn();
      const seoSpy = createSeoSpy();

      TestBed.configureTestingModule({
        imports: [BairroDetailPageComponent],
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([]),
          { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
          { provide: ErrorHandler, useValue: { handleError } },
          { provide: SeoService, useValue: seoSpy },
          {
            provide: BairrosService,
            useValue: {
              bairros: signal(BAIRROS_BH),
              isLoadingDetail: signal(false),
              getBySlug: () => bairro,
              loadBySlug: vi.fn().mockResolvedValue(bairro),
            },
          },
          {
            provide: LancamentosService,
            useValue: {
              lancamentos: signal(LANCAMENTOS),
            },
          },
        ],
      });

      const fixture = TestBed.createComponent(BairroDetailPageComponent);
      fixture.componentRef.setInput('slug', bairro.slug);
      await fixture.whenStable();

      const host = fixture.nativeElement as HTMLElement;
      const heroImg = host.querySelector('figure img') as HTMLImageElement | null;

      expect(host.querySelector('app-error-state')).toBeNull();
      expect(handleError).not.toHaveBeenCalled();
      expect(heroImg).not.toBeNull();
      expect(heroImg?.getAttribute('sizes')).toBe('100vw');
      expect(heroImg?.getAttribute('alt')).toBe(bairro.media?.alt);
      expect(heroImg?.getAttribute('src')).toBe(bairro.media?.url);
    },
  );

  it('LancamentoDetailPageComponent renders ErrorStateComponent with a single navbar/footer when @boundary catches an error and recovers on retry', async () => {
    const isLoadingDetail = signal(false);
    const validLaunch = LANCAMENTOS[0];
    let shouldThrow = true;
    // Getter on `galeria` throws synchronously inside PrimeViewLandingComponent within @boundary.
    const flakyLaunch: Lancamento = {
      ...validLaunch,
      get galeria(): Lancamento['galeria'] {
        if (shouldThrow) {
          throw new Error('Simulated launch render failure');
        }
        return validLaunch.galeria;
      },
    };
    const currentLaunch = signal<Lancamento>(flakyLaunch);
    const loadBySlug = vi.fn().mockResolvedValue(validLaunch);
    const seoSpy = createSeoSpy();

    TestBed.configureTestingModule({
      imports: [LancamentoDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ErrorHandler, useValue: { handleError: vi.fn() } },
        { provide: SeoService, useValue: seoSpy },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            isLoadingDetail,
            getBySlug: () => currentLaunch(),
            loadBySlug,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(LancamentoDetailPageComponent);
    fixture.componentRef.setInput('slug', validLaunch.slug);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-navbar').length).toBe(1);
    expect(host.querySelectorAll('main').length).toBe(1);
    expect(host.querySelectorAll('app-footer').length).toBe(1);
    expect(host.querySelector('app-not-found-page')).toBeNull();
    expect(host.querySelector('app-error-state')).not.toBeNull();

    shouldThrow = false;
    currentLaunch.set(validLaunch);
    const retryButton = host.querySelector('app-error-state button') as HTMLButtonElement | null;
    expect(retryButton).not.toBeNull();
    retryButton?.click();
    await fixture.whenStable();

    expect(loadBySlug).toHaveBeenCalledWith(validLaunch.slug);
    expect(host.querySelector('app-error-state')).toBeNull();
    expect(host.querySelector('app-prime-view-landing')).not.toBeNull();
  });

  it('BairrosPageComponent renders ErrorStateComponent with retry when @boundary catches a list render error', async () => {
    const validBairros = [...BAIRROS_BH];
    let shouldThrow = true;
    // Getter on `resumo` throws only inside @boundary list rendering, leaving header & filter pills intact.
    const flakyBairros: BairroGuide[] = [
      {
        ...BAIRROS_BH[0],
        get resumo(): string {
          if (shouldThrow) {
            throw new Error('Simulated bairros list render failure');
          }
          return BAIRROS_BH[0].resumo;
        },
      },
    ];
    const bairrosSignal = signal<BairroGuide[]>(flakyBairros);
    const loadBairros = vi.fn().mockResolvedValue(validBairros);
    const seoSpy = createSeoSpy();

    TestBed.configureTestingModule({
      imports: [BairrosPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ErrorHandler, useValue: { handleError: vi.fn() } },
        { provide: SeoService, useValue: seoSpy },
        {
          provide: BairrosService,
          useValue: {
            bairros: bairrosSignal,
            loadBairros,
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairrosPageComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-navbar').length).toBe(1);
    expect(host.querySelectorAll('app-footer').length).toBe(1);
    expect(host.querySelector('app-error-state')).not.toBeNull();
    expect(host.textContent).toContain('Não foi possível carregar os bairros');

    shouldThrow = false;
    bairrosSignal.set(validBairros);
    const retryButton = host.querySelector('app-error-state button') as HTMLButtonElement | null;
    retryButton?.click();
    await fixture.whenStable();

    expect(loadBairros).toHaveBeenCalled();
    expect(host.querySelector('app-error-state')).toBeNull();
  });
});
