import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type Lancamento } from '../../core';
import { PrimeViewLandingComponent } from './prime-view-landing.component';

const MOCK_LAUNCH_WITH_CONTEXT: Lancamento = {
  slug: 'prime-view',
  nome: 'Prime View',
  tagline: '2 quartos no Estoril',
  bairro: 'Estoril',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  endereco: 'Rua Teste, 100',
  badge: 'Lançamento',
  tags: ['2 quartos'],
  quartos: '2 quartos',
  metragem: '58 m²',
  tipologias: 'Tipo e Garden',
  vagas: '1 vaga',
  precoAPartirDe: 500_000,
  resumo: 'Resumo do empreendimento.',
  corCapa: 'moss',
  imagem: '/images/lancamentos/prime-view/cover.webp',
  imagemWidth: 1024,
  imagemHeight: 614,
  imagemAlt: 'Fachada do Prime View',
  diferenciais: ['Varanda gourmet'],
  entorno: [{ local: 'Supernosso Estoril', tempo: '4 min a pé' }],
  contextoBairro: {
    titulo: 'Indicadores do Estoril',
    fonte: 'Fonte: Pesquisa local',
    indicadores: [
      { valor: 'R$ 12.500', rotulo: 'Preço médio do m²' },
      { valor: '94%', rotulo: 'Liquidez na região' },
    ],
    resumoDemanda: 'Demanda consistente por 2 quartos no bairro.',
  },
  whatsappMensagem: 'Olá, gostaria de saber mais sobre o Prime View.',
};

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];

  observe(): void {
    // No-op in jsdom unit tests.
  }

  unobserve(): void {
    // No-op in jsdom unit tests.
  }

  disconnect(): void {
    // No-op in jsdom unit tests.
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

describe('PrimeViewLandingComponent', () => {
  let fixture: ComponentFixture<PrimeViewLandingComponent>;

  beforeEach(() => {
    if (!window.matchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: () => ({
          matches: false,
          media: '',
          onchange: null,
          addListener: () => undefined,
          removeListener: () => undefined,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          dispatchEvent: () => false,
        }),
      });
    }
    if (!('IntersectionObserver' in globalThis)) {
      Object.defineProperty(globalThis, 'IntersectionObserver', {
        writable: true,
        value: MockIntersectionObserver,
      });
    }

    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(PrimeViewLandingComponent);
    fixture.componentRef.setInput('item', MOCK_LAUNCH_WITH_CONTEXT);
  });

  it('orders <dt> before <dd> inside every <dl> > div while preserving flex-col-reverse for neighborhood stats', async () => {
    await fixture.whenStable();

    const dlGroups = Array.from(
      fixture.nativeElement.querySelectorAll('dl > div'),
    ) as HTMLElement[];
    expect(dlGroups.length).toBeGreaterThan(0);

    for (const group of dlGroups) {
      const children = Array.from(group.children);
      const firstDtIndex = children.findIndex((el) => el.tagName === 'DT');
      const firstDdIndex = children.findIndex((el) => el.tagName === 'DD');
      expect(firstDtIndex).toBeGreaterThanOrEqual(0);
      expect(firstDdIndex).toBeGreaterThan(firstDtIndex);
    }

    const statGroups = dlGroups.filter((group) => group.classList.contains('flex-col-reverse'));
    expect(statGroups.length).toBe(2);
    expect(statGroups[0].children[0]?.tagName).toBe('DT');
    expect(statGroups[0].children[0]?.textContent?.trim()).toBe('Preço médio do m²');
    expect(statGroups[0].children[1]?.tagName).toBe('DD');
    expect(statGroups[0].children[1]?.textContent?.trim()).toBe('R$ 12.500');
  });
});
