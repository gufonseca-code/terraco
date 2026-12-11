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

const MOCK_LAUNCH_WITH_DIRECT_AND_RENTAL: Lancamento = {
  ...MOCK_LAUNCH,
  slug: 'brumadinho-165',
  nome: 'Brumadinho 165',
  bairro: 'Prado',
  badge: 'Pré-lançamento',
  fluxoDireto: {
    modelo: 'Obra a preço de custo',
    valorPadrao: 400_000,
    valorMinimo: 300_000,
    valorMaximo: 600_000,
    passo: 10_000,
    sinalPercentual: 30,
    sinalParcelas: 3,
    prazosMeses: [36, 48],
    planoHibridoMensalPercentual: 40,
    planoHibridoAnualPercentual: 10,
    planoHibridoAnuaisMeses: [12, 24],
    planoHibridoChavesPercentual: 10,
    inccSimuladoAnual: 0.05,
    observacao: 'Fluxo estimado de pré-lançamento.',
  },
  potencialLocacao: {
    longaDuracao: [{ configuracao: '1 quarto', mensalBruto: 3_000, anualBruto: 36_000 }],
    curtaDuracao: {
      fonteMercado: 'BNBCalc / Airbtics (fev/2026)',
      anunciosAtivosBh: 4_200,
      crescimentoOfertaAnualPct: 18,
      diariaMediaBh: 250,
      ocupacaoBaseBhPct: 60,
      valorReferenciaPadrao: 400_000,
      valoresReferenciaOpcoes: [350_000, 400_000],
      diariasOpcoes: [220, 250, 280],
      ocupacoesOpcoesPct: [50, 60, 70, 80],
      ocupacaoPadraoPct: 60,
      opexPadraoPct: 30,
      diasPorMes: 30.4,
    },
    avisoConformidade: 'Valores ilustrativos.',
  },
};

function decodeWhatsAppText(href: string): string {
  const url = new URL(href);
  return url.searchParams.get('text') ?? '';
}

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

  it('formats bank financing WhatsApp draft in concise Portuguese with optional FGTS', async () => {
    await fixture.whenStable();
    const withoutFgts = decodeWhatsAppText(component.whatsappSimulationHref());
    expect(withoutFgts).toContain('Oi! Simulei o financiamento do Prime View (Estoril)');
    expect(withoutFgts).toContain('prazo de 30 anos e parcela estimada em');
    expect(withoutFgts).toContain('Pode me enviar a tabela atualizada e as condições?');
    expect(withoutFgts).not.toContain('FGTS');

    component.fgtsAmount.set(30_000);
    await fixture.whenStable();
    const withFgts = decodeWhatsAppText(component.whatsappSimulationHref());
    expect(withFgts).toContain('(com ');
    expect(withFgts).toContain('de FGTS)');
  });

  it('formats direct-flow WhatsApp draft concisely without sinal or INCC dumps', async () => {
    fixture.componentRef.setInput('item', MOCK_LAUNCH_WITH_DIRECT_AND_RENTAL);
    await fixture.whenStable();

    const text = decodeWhatsAppText(component.whatsappDirectFlowHref());
    expect(text).toContain('Oi! Simulei o fluxo direto do Brumadinho 165 (Prado)');
    expect(text).toContain('no plano mensais iguais (70%) em 36 meses');
    expect(text).toContain('Pode me enviar a tabela oficial de pré-lançamento a preço de custo?');
    expect(text).not.toContain('sinal em');
    expect(text).not.toContain('INCC');
  });

  it('renders single-level market attribution and natural Portuguese rental WhatsApp draft', async () => {
    fixture.componentRef.setInput('item', MOCK_LAUNCH_WITH_DIRECT_AND_RENTAL);
    component.setSimulatorMode('rental');
    await fixture.whenStable();

    const hostText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(hostText).toContain('Base BH · BNBCalc / Airbtics (fev/2026):');
    expect(hostText).not.toContain('Base BH (BNBCalc / Airbtics (fev/2026))');

    const text = decodeWhatsAppText(component.whatsappRentalHref());
    expect(text).toContain('Oi! Simulei a locação por temporada do Brumadinho 165 (Prado)');
    expect(text).toContain('Pode me enviar o estudo completo e os detalhes da convenção?');
    expect(text).not.toContain('short-stay');
    expect(text).not.toContain('diária de');
    expect(text).not.toContain('ocupação de');
  });
});
