import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import { LANCAMENTOS, type Lancamento } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { LiveAnnouncerService } from '../../core/live-announcer.service';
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

  it('announces loading once via LiveAnnouncerService while rendering decorative skeletons', async () => {
    const lancamentosSignal = signal<readonly Lancamento[]>([]);
    const isLoadingSignal = signal<boolean>(true);
    const listErrorSignal = signal<boolean>(false);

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
          },
        },
      ],
    });

    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');

    const fixture = TestBed.createComponent(FeaturedLaunchesComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('app-launch-card-skeleton')).toHaveLength(2);
    expect(root.querySelector('[role="status"]')).toBeNull();
    expect(root.querySelector('[aria-busy="true"]')).toBeNull();
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith('Carregando lançamentos selecionados.');

    lancamentosSignal.set(LANCAMENTOS);
    isLoadingSignal.set(false);
    await fixture.whenStable();

    expect(announceSpy).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });
});
