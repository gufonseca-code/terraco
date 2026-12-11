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

  it('omits recurring costs section when custosMensaisEstimados is absent', async () => {
    await fixture.whenStable();
    expect(component.hasRecurringCosts()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-recurring-costs"]'),
    ).toBeNull();
  });

  it('displays Condomínio, IPTU, and combined monthly housing cost in bank financing mode', async () => {
    fixture.componentRef.setInput('item', {
      ...MOCK_LAUNCH,
      custosMensaisEstimados: {
        condominioMensal: 520,
        iptuMensal: 160,
        iptuAnualReferencia: 1920,
        observacaoFonte: 'Valores referenciais sujeitos à convenção do condomínio.',
        estimado: true,
      },
    });
    await fixture.whenStable();

    expect(component.hasRecurringCosts()).toBe(true);
    expect(component.estimatedMonthlyCondoFee()).toBe(520);
    expect(component.estimatedMonthlyIptu()).toBe(160);
    expect(component.totalMonthlyRecurringCosts()).toBe(680);
    expect(component.totalMonthlyHousingCost()).toBe(
      Math.round(component.estimatedMonthlyPayment()) + 680,
    );

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="simulator-recurring-costs"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="simulator-recurring-condo"]')?.textContent).toContain(
      '520',
    );
    expect(el.querySelector('[data-testid="simulator-recurring-iptu"]')?.textContent).toContain(
      '160',
    );
    expect(decodeURIComponent(component.whatsappSimulationHref())).toContain(
      'custo mensal total estimado',
    );
  });

  it('itemizes Condomínio and IPTU without double-counting in short-stay rental mode', async () => {
    fixture.componentRef.setInput('item', {
      ...MOCK_LAUNCH,
      slug: 'brumadinho-165',
      custosMensaisEstimados: {
        condominioMensal: 340,
        iptuMensal: 95,
        iptuAnualReferencia: 1140,
        observacaoFonte: 'Valores referenciais para studio compacto.',
        estimado: true,
      },
      fluxoDireto: {
        modelo: 'Preço de custo',
        valorPadrao: 298_000,
        valorMinimo: 280_000,
        valorMaximo: 420_000,
        passo: 5_000,
        sinalPercentual: 30,
        sinalParcelas: 2,
        prazosMeses: [36, 40],
        planoHibridoMensalPercentual: 40,
        planoHibridoAnualPercentual: 10,
        planoHibridoAnuaisMeses: [12, 24],
        planoHibridoChavesPercentual: 20,
        inccSimuladoAnual: 0.05,
        observacao: 'Fluxo ilustrativo.',
      },
      potencialLocacao: {
        longaDuracao: [
          { configuracao: 'Studio mobiliado', mensalBruto: 2_600, anualBruto: 31_200 },
        ],
        curtaDuracao: {
          fonteMercado: 'AirDNA',
          anunciosAtivosBh: 4_500,
          crescimentoOfertaAnualPct: 22,
          diariaMediaBh: 300,
          ocupacaoBaseBhPct: 60,
          valorReferenciaPadrao: 300_000,
          valoresReferenciaOpcoes: [300_000],
          diariasOpcoes: [300],
          ocupacoesOpcoesPct: [5, 60],
          ocupacaoPadraoPct: 60,
          opexPadraoPct: 30,
          diasPorMes: 30,
        },
        avisoConformidade: 'Estudo ilustrativo.',
      },
    });
    component.setSimulatorMode('rental');
    await fixture.whenStable();

    // Gross = 300 * (30 * 0.6) = 5400; total OpEx budget (30%) = 1620; fixed = 435; variable = 1185
    expect(component.rentalMonthlyGross()).toBeCloseTo(5_400, 2);
    expect(component.rentalMonthlyVariableOpex()).toBeCloseTo(1_185, 2);
    expect(component.rentalMonthlyTotalExpenses()).toBeCloseTo(1_620, 2);
    expect(component.rentalMonthlyNet()).toBeCloseTo(3_780, 2);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="simulator-rental-condo"]')?.textContent).toContain(
      '340',
    );
    expect(el.querySelector('[data-testid="simulator-rental-iptu"]')?.textContent).toContain('95');

    // Ultra-low occupancy (5%): gross = 450, 30% budget = 135 < 435 fixed -> variable = 0, net = 15
    component.selectRentalOccupancy(5);
    await fixture.whenStable();
    expect(component.rentalMonthlyVariableOpex()).toBe(0);
    expect(component.rentalMonthlyTotalExpenses()).toBe(435);
    expect(component.rentalMonthlyNet()).toBeCloseTo(15, 2);
  });
});
