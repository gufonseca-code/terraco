import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  BAIRROS_BH,
  BairrosService,
  LANCAMENTOS,
  LancamentosService,
  type Lancamento,
} from '../../core';
import { GuidedDiscoveryComponent } from './guided-discovery.component';

describe('GuidedDiscoveryComponent', () => {
  let fixture: ComponentFixture<GuidedDiscoveryComponent>;
  let component: GuidedDiscoveryComponent;
  let lancamentosService: LancamentosService;
  let bairrosService: BairrosService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GuidedDiscoveryComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    lancamentosService = TestBed.inject(LancamentosService);
    bairrosService = TestBed.inject(BairrosService);
    lancamentosService.lancamentos.set([...LANCAMENTOS]);
    fixture = TestBed.createComponent(GuidedDiscoveryComponent);
    component = fixture.componentInstance;
  });

  it('derives active neighborhoods dynamically plus Qualquer região and omits zero-launch neighborhoods', async () => {
    await fixture.whenStable();

    expect(component.regiaoOptions()).toEqual([
      'Estoril',
      'Prado',
      'Santa Efigênia',
      'Serrano',
      'Qualquer região',
    ]);

    const regiaoGroup = fixture.nativeElement.querySelector(
      '[aria-labelledby="guided-regiao-label"]',
    ) as HTMLElement;
    const chipLabels = Array.from(regiaoGroup.querySelectorAll('button')).map((btn) =>
      btn.textContent?.trim(),
    );
    expect(chipLabels).toEqual([
      'Estoril',
      'Prado',
      'Santa Efigênia',
      'Serrano',
      'Qualquer região',
    ]);
    expect(chipLabels).not.toContain('Buritis');
    expect(chipLabels).not.toContain('Castelo');
  });

  it('automatically exposes a newly added active neighborhood without component edits', async () => {
    const newLaunch: Lancamento = {
      ...LANCAMENTOS[0],
      slug: 'savassi-preview',
      nome: 'Savassi Preview',
      bairro: 'Savassi',
    };
    lancamentosService.lancamentos.set([...LANCAMENTOS, newLaunch]);
    await fixture.whenStable();

    expect(component.regiaoOptions()).toEqual([
      'Estoril',
      'Prado',
      'Santa Efigênia',
      'Savassi',
      'Serrano',
      'Qualquer região',
    ]);
  });

  it('derives Guias de bairros em BH including Prado linking to /bairros/prado', async () => {
    bairrosService.bairros.set([...BAIRROS_BH]);
    await fixture.whenStable();

    const nav = fixture.nativeElement.querySelector(
      'nav[aria-label="Guias de bairros na descoberta"]',
    ) as HTMLElement;
    expect(nav).not.toBeNull();

    const links = Array.from(nav.querySelectorAll('a')).map((a) => ({
      label: a.textContent?.trim(),
      href: a.getAttribute('href'),
    }));

    expect(links).toEqual([
      { label: 'Estoril', href: '/bairros/estoril' },
      { label: 'Prado', href: '/bairros/prado' },
      { label: 'Santa Efigênia', href: '/bairros/santa-efigenia' },
      { label: 'Serrano', href: '/bairros/serrano' },
      { label: 'Buritis', href: '/bairros/buritis' },
    ]);
  });

  it('matches 3 launches for 2 quartos com suíte and passes canonical typology in ctaQueryParams', async () => {
    component.toggleTipologia('2 quartos com suíte');
    await fixture.whenStable();

    expect(component.matchedLancamentos().map((item) => item.nome)).toEqual([
      'Prime View',
      'Upside Square',
      'Horizon',
    ]);
    expect(component.ctaLabel()).toBe('Ver 3 lançamentos recomendados');
    expect(component.ctaQueryParams()).toEqual({ tipologia: '2 quartos com suíte' });
  });

  it('matches all 4 launches for Studio ou 1 quarto including Prime View and passes canonical typology in ctaQueryParams', async () => {
    component.toggleTipologia('Studio ou 1 quarto');
    await fixture.whenStable();

    expect(component.matchedLancamentos().map((item) => item.nome)).toEqual([
      'Prime View',
      'Upside Square',
      'Horizon',
      'Brumadinho 165',
    ]);
    expect(component.ctaLabel()).toBe('Ver 4 lançamentos recomendados');
    expect(component.ctaQueryParams()).toEqual({ tipologia: 'Studio ou 1 quarto' });
  });

  it('matches Horizon and Prime View for Sair do aluguel with entradaMinima reasons and excludes Brumadinho 165', async () => {
    component.toggleObjetivo('Sair do aluguel');
    await fixture.whenStable();

    expect(component.matchedLancamentos().map((item) => item.nome)).toEqual([
      'Horizon',
      'Prime View',
    ]);
    expect(component.ctaLabel()).toBe('Ver 2 lançamentos recomendados');
    expect(component.ctaQueryParams()).toEqual({ objetivo: 'Sair do aluguel' });

    const matches = component.inlineMatches();
    expect(matches).toHaveLength(2);
    expect(matches[0].reason).toContain('22.566');
    expect(matches[1].reason).toContain('38.774');
    expect(matches.every((match) => !match.reason.includes('fluxo facilitado na planta'))).toBe(
      true,
    );
  });

  it('previews Brumadinho 165 when Prado is selected and hands off bairro=Prado', async () => {
    component.toggleRegiao('Prado');
    await fixture.whenStable();

    expect(component.matchedLancamentos().map((item) => item.nome)).toEqual(['Brumadinho 165']);
    expect(component.ctaLabel()).toBe('Ver 1 lançamento recomendado');
    expect(component.ctaQueryParams()).toEqual({ bairro: 'Prado' });
  });
});
