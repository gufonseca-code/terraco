import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { terracoImageLoader } from '../../app.config';
import { LancamentosService } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { HOME_LEAD_IMAGE_SIZES } from '../launches/launch-card.component';
import { HeroSearchComponent } from './hero-search.component';

describe('HeroSearchComponent', () => {
  let fixture: ComponentFixture<HeroSearchComponent>;
  let component: HeroSearchComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HeroSearchComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: { lancamentos: signal(LANCAMENTOS).asReadonly() },
        },
      ],
    });
    fixture = TestBed.createComponent(HeroSearchComponent);
    component = fixture.componentInstance;
  });

  it('renders the featured launch editorial link with sr-only development name', async () => {
    await fixture.whenStable();

    const lead = component.leadLaunch();
    expect(lead).not.toBeNull();

    const link = fixture.nativeElement.querySelector(
      'article app-editorial-link a',
    ) as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toBe(`/lancamentos/${lead!.slug}`);
    expect(link.textContent?.trim()).toBe(`Ver detalhes ${lead!.nome}`);
    expect(link.querySelector('span:not(.sr-only)')?.textContent).toBe('Ver detalhes');
    expect(link.querySelector('span.sr-only')?.textContent).toBe(` ${lead!.nome}`);
    expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('marks the desktop hero lead image as high priority with eager loading and unified responsive sizes', async () => {
    await fixture.whenStable();

    const heroImg = fixture.nativeElement.querySelector(
      '[data-testid="hero-lead-cover-image"]',
    ) as HTMLImageElement | null;
    expect(heroImg).not.toBeNull();
    expect(heroImg?.getAttribute('fetchpriority')).toBe('high');
    expect(heroImg?.getAttribute('loading')).toBe('eager');
    expect(heroImg?.getAttribute('srcset')).toBeTruthy();
    expect(heroImg?.getAttribute('sizes')).toBe(HOME_LEAD_IMAGE_SIZES);
    expect(heroImg?.getAttribute('sizes')).not.toContain('auto,');
  });

  it('routes QUICK_NEIGHBORHOODS chips with bairro query params while keeping tipologia chip structured', async () => {
    await fixture.whenStable();

    const shortcutsNav = fixture.nativeElement.querySelector(
      'nav[aria-label="Atalhos de busca em BH"]',
    ) as HTMLElement | null;
    expect(shortcutsNav).not.toBeNull();

    const chipLinks = Array.from(
      shortcutsNav?.querySelectorAll<HTMLAnchorElement>('a[appm3chip], a.terraco-m3-chip') ?? [],
    );
    expect(chipLinks).toHaveLength(component.quickNeighborhoods.length + 1);

    component.quickNeighborhoods.forEach((bairro, index) => {
      const link = chipLinks[index];
      expect(link?.textContent?.trim()).toBe(bairro);
      expect(link?.getAttribute('href')).toBe(`/lancamentos?bairro=${encodeURIComponent(bairro)}`);
    });

    const typologyChip = chipLinks[component.quickNeighborhoods.length];
    expect(typologyChip?.textContent?.trim()).toBe('2 quartos');
    expect(typologyChip?.getAttribute('href')).toBe('/lancamentos?tipologia=2%20quartos');
  });
});
