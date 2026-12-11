import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import { LANCAMENTOS, type Lancamento } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { FeaturedLaunchesComponent } from './featured-launches.component';

describe('FeaturedLaunchesComponent', () => {
  it('keeps the featured launches section visible with an inline recovery card when listError is true and recovers on retry', async () => {
    const lancamentosSignal = signal<readonly Lancamento[]>([]);
    const isLoadingSignal = signal<boolean>(false);
    const listErrorSignal = signal<boolean>(true);
    let resolveRetry!: (value: readonly Lancamento[]) => void;

    const retryList = vi.fn().mockImplementation(() => {
      isLoadingSignal.set(true);
      return new Promise<readonly Lancamento[]>((resolve) => {
        resolveRetry = resolve;
      });
    });

    TestBed.configureTestingModule({
      imports: [FeaturedLaunchesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            isLoadingList: isLoadingSignal,
            listError: listErrorSignal,
            retryList,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FeaturedLaunchesComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const section = root.querySelector('section#lancamentos-selecionados');
    expect(section).not.toBeNull();
    expect(root.querySelector('h2')?.textContent?.trim()).toBe('Lançamentos selecionados em BH');
    expect(root.querySelector('[role="alert"]')).not.toBeNull();

    const retryButton = root.querySelector<HTMLButtonElement>(
      '[data-testid="featured-launches-error-recovery"] button',
    );
    expect(retryButton).not.toBeNull();
    expect(retryButton?.disabled).toBe(false);
    expect(retryButton?.textContent?.trim()).toBe('Tentar novamente');

    retryButton?.click();
    await fixture.whenStable();

    expect(retryList).toHaveBeenCalledTimes(1);
    expect(retryButton?.disabled).toBe(true);
    expect(retryButton?.getAttribute('aria-busy')).toBe('true');
    expect(retryButton?.textContent?.trim()).toBe('Tentando novamente…');

    lancamentosSignal.set(LANCAMENTOS);
    listErrorSignal.set(false);
    isLoadingSignal.set(false);
    resolveRetry(LANCAMENTOS);
    await fixture.whenStable();

    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelectorAll('app-launch-card').length).toBeGreaterThan(0);

    fixture.destroy();
  });

  it('renders only secondary launches without duplicating the hero lead launch or marking cover images as high priority', async () => {
    TestBed.configureTestingModule({
      imports: [FeaturedLaunchesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly Lancamento[]>(LANCAMENTOS).asReadonly(),
            isLoadingList: signal(false).asReadonly(),
            listError: signal(false).asReadonly(),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FeaturedLaunchesComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const leadSlug = LANCAMENTOS[0]!.slug;
    const expectedSecondary = LANCAMENTOS.slice(1, 6);
    const cards = Array.from(root.querySelectorAll('app-launch-card'));
    expect(cards).toHaveLength(expectedSecondary.length);

    const coverImgs = Array.from(
      root.querySelectorAll<HTMLImageElement>('img[data-testid="lancamentos-cover-image"]'),
    );
    expect(coverImgs).toHaveLength(expectedSecondary.length);
    for (const img of coverImgs) {
      expect(img.getAttribute('data-slug')).not.toBe(leadSlug);
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('fetchpriority')).not.toBe('high');
    }

    fixture.destroy();
  });

  it('keeps the section heading and catalog link visible without rendering empty card containers when only one launch exists', async () => {
    TestBed.configureTestingModule({
      imports: [FeaturedLaunchesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly Lancamento[]>([LANCAMENTOS[0]!]).asReadonly(),
            isLoadingList: signal(false).asReadonly(),
            listError: signal(false).asReadonly(),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FeaturedLaunchesComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('section#lancamentos-selecionados')).not.toBeNull();
    expect(root.querySelector('h2')?.textContent?.trim()).toBe('Lançamentos selecionados em BH');
    expect(root.querySelector('a[href="/lancamentos"]')).not.toBeNull();
    expect(root.querySelectorAll('app-launch-card')).toHaveLength(0);

    fixture.destroy();
  });
});
