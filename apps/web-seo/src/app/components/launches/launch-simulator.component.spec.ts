import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { type Lancamento } from '../../core';
import { LaunchSimulatorComponent } from './launch-simulator.component';

const MOCK_LAUNCH: Lancamento = {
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
  whatsappMensagem: 'Olá, gostaria de saber mais sobre o Prime View.',
};

describe('LaunchSimulatorComponent', () => {
  let fixture: ComponentFixture<LaunchSimulatorComponent>;
  let component: LaunchSimulatorComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchSimulatorComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LaunchSimulatorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('item', MOCK_LAUNCH);
  });

  it('initializes property value from launch price', async () => {
    await fixture.whenStable();
    expect(component.propertyValue()).toBe(500_000);
    expect(component.cashDownPayment()).toBe(100_000);
    expect(component.financedAmount()).toBe(400_000);
  });

  it('recomputes financed amount when down payment percent changes', async () => {
    await fixture.whenStable();
    component.downPaymentPercent.set(30);
    await fixture.whenStable();

    expect(component.cashDownPayment()).toBe(150_000);
    expect(component.financedAmount()).toBe(350_000);
    expect(component.estimatedMonthlyPayment()).toBeGreaterThan(0);
  });

  it('renders valid <dl> markup without <p> children in long-stay rental mode', async () => {
    const launchWithRental: Lancamento = {
      ...MOCK_LAUNCH,
      fluxoDireto: {
        modelo: 'Direto com a construtora',
        valorPadrao: 450_000,
        valorMinimo: 300_000,
        valorMaximo: 600_000,
        passo: 10_000,
        sinalPercentual: 10,
        sinalParcelas: 3,
        prazosMeses: [36],
        planoHibridoMensalPercentual: 40,
        planoHibridoAnualPercentual: 20,
        planoHibridoAnuaisMeses: [12, 24],
        planoHibridoChavesPercentual: 30,
        inccSimuladoAnual: 5,
        observacao: 'Simulação ilustrativa.',
      },
      potencialLocacao: {
        longaDuracao: [
          {
            configuracao: 'Studio mobiliado',
            mensalBruto: 3_200,
            anualBruto: 38_400,
            detalhe: 'Referência de mercado',
          },
        ],
        avisoConformidade: 'Valores estimados.',
      },
    };

    fixture.componentRef.setInput('item', launchWithRental);
    await fixture.whenStable();
    component.setSimulatorMode('rental');
    await fixture.whenStable();

    const dlElements = Array.from(fixture.nativeElement.querySelectorAll('dl')) as HTMLElement[];
    expect(dlElements.length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelectorAll('dl > p, dl > div > p').length).toBe(0);

    const longStayGroup = fixture.nativeElement.querySelector('dl > div') as HTMLElement | null;
    expect(longStayGroup).not.toBeNull();
    const childTags = Array.from(longStayGroup?.children ?? []).map((el) => el.tagName);
    expect(childTags).toEqual(['DT', 'DD', 'DD']);
  });

  it('renders bank financing toggle rows as connected M3 button groups', async () => {
    await fixture.whenStable();
    const flexGroups = fixture.nativeElement.querySelectorAll('.terraco-m3-group');
    const gridGroups = fixture.nativeElement.querySelectorAll('.terraco-m3-group-grid');
    expect(flexGroups.length).toBe(2);
    expect(gridGroups.length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.terraco-m3-group-item').length).toBeGreaterThan(
      0,
    );
  });
});
