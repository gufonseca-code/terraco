import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { terracoImageLoader } from '../../app.config';
import { BairrosService, LancamentosService } from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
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
        {
          provide: BairrosService,
          useValue: { bairros: signal(BAIRROS_BH).asReadonly() },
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

  it('renders the hero lead launch across all viewports with a responsive spec grid and high-priority image', async () => {
    await fixture.whenStable();

    const leadArticle = fixture.nativeElement.querySelector('article') as HTMLElement | null;
    expect(leadArticle).not.toBeNull();
    expect(leadArticle?.classList.contains('hidden')).toBe(false);

    const specGrid = leadArticle?.querySelector('dl') as HTMLElement | null;
    expect(specGrid).not.toBeNull();
    expect(specGrid?.classList.contains('grid-cols-2')).toBe(true);
    expect(specGrid?.classList.contains('sm:grid-cols-3')).toBe(true);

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

  it('routes all QUICK_NEIGHBORHOODS chips and the tipologia chip to filtered /lancamentos with rel="nofollow"', async () => {
    await fixture.whenStable();

    const shortcutsNav = fixture.nativeElement.querySelector(
      'nav[aria-label="Atalhos de busca em BH"]',
    ) as HTMLElement | null;
    expect(shortcutsNav).not.toBeNull();

    const chipLinks = Array.from(
      shortcutsNav?.querySelectorAll<HTMLAnchorElement>('a[appm3chip], a.terraco-m3-chip') ?? [],
    );
    expect(chipLinks).toHaveLength(component.quickNeighborhoods.length + 1);

    const expectedHrefs = [
      '/lancamentos?bairro=Estoril',
      '/lancamentos?bairro=Prado',
      '/lancamentos?bairro=Santa%20Efig%C3%AAnia',
      '/lancamentos?bairro=Serrano',
    ];

    component.quickNeighborhoods.forEach((bairro, index) => {
      const link = chipLinks[index];
      expect(link?.textContent?.trim()).toBe(bairro);
      expect(link?.getAttribute('href')).toBe(expectedHrefs[index]);
      expect(link?.getAttribute('rel')).toBe('nofollow');
      expect(link?.getAttribute('aria-label')).toBe(`Buscar lançamentos em ${bairro}`);
      expect(link?.classList.contains('min-h-[44px]')).toBe(true);
    });

    const typologyChip = chipLinks[component.quickNeighborhoods.length];
    expect(typologyChip?.textContent?.trim()).toBe('2 quartos');
    expect(typologyChip?.getAttribute('href')).toBe('/lancamentos?tipologia=2%20quartos');
    expect(typologyChip?.getAttribute('rel')).toBe('nofollow');
  });
});
