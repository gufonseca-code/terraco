import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BairrosService, LancamentosService } from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { HeroSearchComponent } from './hero-search.component';

describe('HeroSearchComponent', () => {
  let fixture: ComponentFixture<HeroSearchComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HeroSearchComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
        {
          provide: LancamentosService,
          useValue: { lancamentos: signal(LANCAMENTOS).asReadonly() },
        },
        {
          provide: BairrosService,
          useValue: { bairros: signal(BAIRROS_BH).asReadonly() },
        },
      ],
    });
    fixture = TestBed.createComponent(HeroSearchComponent);
  });

  it('renders the hero lead launch across all viewports with a responsive spec grid and high-priority image', async () => {
    await fixture.whenStable();

    const leadArticle = fixture.nativeElement.querySelector('article') as HTMLElement | null;
    expect(leadArticle).not.toBeNull();
    expect(leadArticle?.classList.contains('hidden')).toBe(false);

    const specGrid = leadArticle?.querySelector('dl') as HTMLElement | null;
    expect(specGrid).not.toBeNull();
    expect(specGrid?.classList.contains('grid-cols-2')).toBe(true);
    expect(specGrid?.classList.contains('sm:grid-cols-3')).toBe(true);

    const specItems = Array.from(specGrid?.querySelectorAll(':scope > div') ?? []);
    expect(specItems).toHaveLength(3);
    expect(specItems[2]?.classList.contains('col-span-2')).toBe(true);
    expect(specItems[2]?.classList.contains('sm:col-span-1')).toBe(true);

    const heroImg = fixture.nativeElement.querySelector(
      '[data-testid="hero-lead-cover-image"]',
    ) as HTMLImageElement | null;
    expect(heroImg).not.toBeNull();
    expect(heroImg?.getAttribute('fetchpriority')).toBe('high');
    expect(heroImg?.getAttribute('loading')).toBe('eager');
  });
});
