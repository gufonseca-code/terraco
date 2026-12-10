import { IMAGE_LOADER } from '@angular/common';
import { PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../app.config';
import { lancamentoDetailResolver } from '../core/lancamentos.resolvers';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { LancamentoDetailPageComponent } from './lancamento-detail.page';

const SAMPLE_LAUNCH: Lancamento = LANCAMENTOS[0]!;

function createRouteSnapshot(slug: string): ActivatedRouteSnapshot {
  return {
    paramMap: convertToParamMap({ slug }),
  } as unknown as ActivatedRouteSnapshot;
}

describe('lancamentoDetailResolver', () => {
  it('returns immediately on the browser while triggering loadBySlug in the background', () => {
    let resolveLoad!: (value: Lancamento | undefined) => void;
    const loadPromise = new Promise<Lancamento | undefined>((resolve) => {
      resolveLoad = resolve;
    });
    const loadBySlug = vi.fn().mockReturnValue(loadPromise);
    const getBySlug = vi.fn().mockReturnValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: LancamentosService,
          useValue: { loadBySlug, getBySlug },
        },
      ],
    });

    const result = TestBed.runInInjectionContext(() =>
      lancamentoDetailResolver(
        createRouteSnapshot('prime-view'),
        {} as unknown as RouterStateSnapshot,
      ),
    );

    expect(result).toBeUndefined();
    expect(loadBySlug).toHaveBeenCalledWith('prime-view');
    expect(getBySlug).toHaveBeenCalledWith('prime-view');
    resolveLoad(SAMPLE_LAUNCH);
  });

  it('awaits loadBySlug on the server', async () => {
    const loadBySlug = vi.fn().mockResolvedValue(SAMPLE_LAUNCH);
    const getBySlug = vi.fn().mockReturnValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'server' },
        {
          provide: LancamentosService,
          useValue: { loadBySlug, getBySlug },
        },
      ],
    });

    const result = TestBed.runInInjectionContext(() =>
      lancamentoDetailResolver(
        createRouteSnapshot('prime-view'),
        {} as unknown as RouterStateSnapshot,
      ),
    );

    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toEqual(SAMPLE_LAUNCH);
    expect(loadBySlug).toHaveBeenCalledWith('prime-view');
    expect(getBySlug).not.toHaveBeenCalled();
  });
});

describe('LancamentoDetailPageComponent', () => {
  it('renders app-launch-detail-skeleton and skips not-found SEO metadata while loading, then renders detail or 404 on completion', async () => {
    const isLoadingDetail = signal<boolean>(true);
    const currentItem = signal<Lancamento | undefined>(undefined);
    const updateLancamentoDetailMeta = vi.fn();
    const updateNotFoundMeta = vi.fn();

    TestBed.configureTestingModule({
      imports: [LancamentoDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([]),
            isLoadingDetail,
            getBySlug: () => currentItem(),
          },
        },
        {
          provide: SeoService,
          useValue: {
            updateLancamentoDetailMeta,
            updateNotFoundMeta,
          },
        },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(LancamentoDetailPageComponent);
    fixture.componentRef.setInput('slug', 'dynamic-launch');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-launch-detail-skeleton')).not.toBeNull();
    expect(root.querySelector('app-not-found-page')).toBeNull();
    expect(root.querySelector('app-prime-view-landing')).toBeNull();
    expect(updateNotFoundMeta).not.toHaveBeenCalled();
    expect(updateLancamentoDetailMeta).not.toHaveBeenCalled();

    // Resolve with a launch -> renders landing component and updates detail SEO meta
    currentItem.set(SAMPLE_LAUNCH);
    isLoadingDetail.set(false);
    await fixture.whenStable();

    expect(root.querySelector('app-launch-detail-skeleton')).toBeNull();
    expect(root.querySelector('app-prime-view-landing')).not.toBeNull();
    expect(root.querySelector('app-not-found-page')).toBeNull();
    expect(updateLancamentoDetailMeta).toHaveBeenCalledWith(SAMPLE_LAUNCH);
    expect(updateNotFoundMeta).not.toHaveBeenCalled();

    // Transition to missing slug after load finishes -> renders 404 and updates not-found SEO meta
    currentItem.set(undefined);
    await fixture.whenStable();

    expect(root.querySelector('app-not-found-page')).not.toBeNull();
    expect(updateNotFoundMeta).toHaveBeenCalled();

    fixture.destroy();
  });
});
