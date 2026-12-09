import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { DEFAULT_ANNOUNCE_DEBOUNCE_MS, LiveAnnouncerService, type Lancamento } from '../../core';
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

const MOCK_DIRECT_AND_RENTAL_LAUNCH: Lancamento = {
  ...MOCK_LAUNCH,
  slug: 'upside-square',
  nome: 'Upside Square',
  precoAPartirDe: 298_000,
  fluxoDireto: {
    modelo: 'Pré-lançamento a preço de custo',
    valorMinimo: 280_000,
    valorMaximo: 420_000,
    valorPadrao: 298_000,
    passo: 1_000,
    sinalPercentual: 30,
    sinalParcelas: 3,
    prazosMeses: [36, 48],
    planoHibridoMensalPercentual: 40,
    planoHibridoAnualPercentual: 10,
    planoHibridoAnuaisMeses: [12, 24],
    planoHibridoChavesPercentual: 10,
    inccSimuladoAnual: 0.05,
    observacao: 'Fluxo direto simulado.',
  },
  potencialLocacao: {
    longaDuracao: [
      {
        configuracao: 'Studio mobiliado',
        mensalBruto: 3_200,
        anualBruto: 38_400,
      },
    ],
    curtaDuracao: {
      fonteMercado: 'AirDNA',
      anunciosAtivosBh: 4_500,
      crescimentoOfertaAnualPct: 18,
      diariaMediaBh: 344,
      ocupacaoBaseBhPct: 56,
      ocupacaoPadraoPct: 56,
      diasPorMes: 30.4,
      opexPadraoPct: 30,
      valorReferenciaPadrao: 319_000,
      valoresReferenciaOpcoes: [298_000, 319_000, 360_000],
      diariasOpcoes: [280, 344, 420],
      ocupacoesOpcoesPct: [45, 56, 65, 75],
    },
    avisoConformidade: 'Valores indicativos.',
  },
};

describe('LaunchSimulatorComponent', () => {
  let fixture: ComponentFixture<LaunchSimulatorComponent>;
  let component: LaunchSimulatorComponent;
  let liveAnnouncer: LiveAnnouncerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchSimulatorComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LaunchSimulatorComponent);
    component = fixture.componentInstance;
    liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    fixture.componentRef.setInput('item', MOCK_LAUNCH);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('initializes property value from launch price without announcing on initial render', async () => {
    await fixture.whenStable();
    expect(component.propertyValue()).toBe(500_000);
    expect(component.cashDownPayment()).toBe(100_000);
    expect(component.financedAmount()).toBe(400_000);
    expect(liveAnnouncer.message()).toBe('');
  });

  it('recomputes financed amount when down payment percent changes', async () => {
    await fixture.whenStable();
    component.downPaymentPercent.set(30);
    await fixture.whenStable();

    expect(component.cashDownPayment()).toBe(150_000);
    expect(component.financedAmount()).toBe(350_000);
    expect(component.estimatedMonthlyPayment()).toBeGreaterThan(0);
  });

  it('announces standard financing updates immediately on chip selection and debounces slider input', async () => {
    vi.useFakeTimers();
    await fixture.whenStable();

    component.selectDownPaymentPercent(30);
    expect(liveAnnouncer.message()).toContain(component.formattedMonthlyPayment());
    expect(liveAnnouncer.message()).toContain(component.formattedFinancedAmount());

    const sliderEvent1 = { target: { value: '600000' } } as unknown as Event;
    const sliderEvent2 = { target: { value: '700000' } } as unknown as Event;
    const previousMessage = liveAnnouncer.message();

    component.onPropertyValueInput(sliderEvent1);
    component.onPropertyValueInput(sliderEvent2);
    expect(liveAnnouncer.message()).toBe(previousMessage);

    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
    expect(liveAnnouncer.message()).toContain(component.formattedMonthlyPayment());
    expect(liveAnnouncer.message()).toContain(component.formattedDownPaymentTotal());
  });

  it('announces direct flow and short-stay rental updates across modes', async () => {
    vi.useFakeTimers();
    fixture.componentRef.setInput('item', MOCK_DIRECT_AND_RENTAL_LAUNCH);
    await fixture.whenStable();
    expect(liveAnnouncer.message()).toBe('');

    component.selectDirectPlan('hybrid');
    expect(liveAnnouncer.message()).toContain(component.formattedDirectMonthlyBase());
    expect(liveAnnouncer.message()).toContain(component.formattedDirectTotal());

    const directSliderEvent = { target: { value: '350000' } } as unknown as Event;
    const beforeSlider = liveAnnouncer.message();
    component.onDirectValueInput(directSliderEvent);
    expect(liveAnnouncer.message()).toBe(beforeSlider);

    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
    expect(liveAnnouncer.message()).toContain(component.formattedDirectMonthlyBase());
    expect(liveAnnouncer.message()).toContain(component.formattedDirectTotal());

    component.setSimulatorMode('rental');
    expect(liveAnnouncer.message()).toContain('Modo locação e renda');
    expect(liveAnnouncer.message()).toContain(component.formattedRentalMonthlyNet());

    component.selectRentalOccupancy(75);
    expect(liveAnnouncer.message()).toContain(component.formattedRentalMonthlyNet());
    expect(liveAnnouncer.message()).toContain(component.formattedRentalYieldPct());
  });
});
