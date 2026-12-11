import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BAIRROS_BH } from '../../core/bairros.data';
import { BairrosService } from '../../core/bairros.service';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { GuidedDiscoveryComponent } from './guided-discovery.component';

describe('GuidedDiscoveryComponent', () => {
  let fixture: ComponentFixture<GuidedDiscoveryComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GuidedDiscoveryComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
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
    fixture = TestBed.createComponent(GuidedDiscoveryComponent);
  });

  it('renders the compact catalog entry band with #descoberta-guiada and no filter matrix or inline preview grid', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const section = root.querySelector('section#descoberta-guiada');
    expect(section).not.toBeNull();
    expect(section?.querySelector('h2')?.textContent?.trim()).toBe(
      'Filtrar por objetivo ou bairro em BH',
    );
    expect(section?.textContent).toContain(
      `Todos os ${LANCAMENTOS.length} lançamentos abertos para você comparar no catálogo completo.`,
    );

    expect(root.querySelector('[data-testid="guided-discovery-matches"]')).toBeNull();
    expect(root.querySelectorAll('.terraco-m3-group')).toHaveLength(0);
    expect(root.textContent).not.toContain('Tipologia');
    expect(root.textContent).not.toContain('Região de BH');
  });

  it('renders 3 single-click objective links routing to /lancamentos with objetivo query params', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const objectiveGroup = root.querySelector(
      '[role="group"][aria-labelledby="guided-objetivo-label"]',
    );
    expect(objectiveGroup).not.toBeNull();

    const objectiveLinks = Array.from(
      objectiveGroup?.querySelectorAll('a[href]') ?? [],
    ) as HTMLAnchorElement[];
    expect(objectiveLinks).toHaveLength(3);

    const expected = [
      { label: 'Sair do aluguel', query: 'objetivo=Sair%20do%20aluguel' },
      { label: 'Dar um upgrade', query: 'objetivo=Dar%20um%20upgrade' },
      { label: 'Investir', query: 'objetivo=Investir' },
    ];

    objectiveLinks.forEach((link, idx) => {
      const target = expected[idx];
      expect(target).toBeDefined();
      if (!target) return;
      expect(link.textContent?.trim()).toBe(target.label);
      expect(link.getAttribute('href')).toBe(`/lancamentos?${target.query}`);
      expect(link.getAttribute('rel')).toBe('nofollow');
      expect(link.classList.contains('min-h-[44px]')).toBe(true);
      expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });
  });

  it('renders the tonal catalog CTA without a redundant adjacent #como-funciona handoff', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const catalogCta = root.querySelector('a.terraco-m3-tonal-btn') as HTMLAnchorElement | null;
    expect(catalogCta).not.toBeNull();
    expect(catalogCta?.textContent?.trim()).toBe('Ver catálogo completo');
    expect(catalogCta?.getAttribute('href')).toBe('/lancamentos');
    expect(catalogCta?.getAttribute('rel')).toBeNull();
    expect(catalogCta?.classList.contains('bg-action')).toBe(false);
    expect(catalogCta?.classList.contains('bg-surface-container-low')).toBe(true);
    expect(catalogCta?.classList.contains('hover:bg-surface-container-lowest')).toBe(true);

    const handoffLink = root.querySelector('a[href="#como-funciona"]') as HTMLAnchorElement | null;
    expect(handoffLink).toBeNull();
  });

  it('sources all published neighborhood guide links dynamically from BairrosService including Prado', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const nav = root.querySelector('app-neighborhood-guides-nav nav') as HTMLElement | null;
    expect(nav).not.toBeNull();

    const guideLinks = Array.from(nav?.querySelectorAll('a[href]') ?? []) as HTMLAnchorElement[];
    expect(guideLinks.map((link) => link.textContent?.trim())).toEqual([
      'Estoril',
      'Prado',
      'Santa Efigênia',
      'Serrano',
      'Buritis',
    ]);
    expect(guideLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/bairros/estoril',
      '/bairros/prado',
      '/bairros/santa-efigenia',
      '/bairros/serrano',
      '/bairros/buritis',
    ]);
  });
});
