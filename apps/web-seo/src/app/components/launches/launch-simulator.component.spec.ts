import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { DEFAULT_ANNOUNCE_DEBOUNCE_MS, LiveAnnouncerService, type Lancamento } from '../../core';
import { LaunchSimulatorComponent } from './launch-simulator.component';
import { SIMULATOR_RANGE_STYLES } from './launch-simulator.styles';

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
    await fixture.whenStable();
    vi.useFakeTimers();

    const downPaymentButtons = Array.from(
      fixture.nativeElement.querySelectorAll('[aria-label="Percentual de entrada"] button'),
    ) as HTMLButtonElement[];
    const button30 = downPaymentButtons.find((btn) => btn.textContent?.trim() === '30%');
    expect(button30).toBeTruthy();

    button30?.click();
    fixture.detectChanges();
    expect(liveAnnouncer.message()).toContain('Parcela estimada de');
    expect(liveAnnouncer.message()).toContain('Valor financiado de');

    const slider = fixture.nativeElement.querySelector(
      '#simulator-property-value',
    ) as HTMLInputElement | null;
    expect(slider).not.toBeNull();

    const previousMessage = liveAnnouncer.message();
    if (slider) {
      slider.value = '600000';
      slider.dispatchEvent(new Event('input'));
      slider.value = '700000';
      slider.dispatchEvent(new Event('input'));
    }
    expect(liveAnnouncer.message()).toBe(previousMessage);

    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
    fixture.detectChanges();
    const monthlyText =
      fixture.nativeElement
        .querySelector('[data-testid="simulator-monthly-payment"]')
        ?.textContent?.replace('/mês', '')
        .trim() ?? '';
    expect(monthlyText).not.toBe('');
    expect(liveAnnouncer.message()).toContain(monthlyText);
    expect(liveAnnouncer.message()).toContain('entrada total de');
  });

  it('announces direct flow and short-stay rental updates across modes', async () => {
    fixture.componentRef.setInput('item', MOCK_DIRECT_AND_RENTAL_LAUNCH);
    await fixture.whenStable();
    expect(liveAnnouncer.message()).toBe('');

    vi.useFakeTimers();

    const hybridBtn = fixture.nativeElement.querySelector(
      '[data-testid="direct-plan-hybrid"]',
    ) as HTMLButtonElement | null;
    expect(hybridBtn).not.toBeNull();
    hybridBtn?.click();
    fixture.detectChanges();

    const hybridMonthly =
      fixture.nativeElement
        .querySelector('[data-testid="simulator-monthly-payment"]')
        ?.textContent?.replace('/mês', '')
        .trim() ?? '';
    const hybridTotal =
      fixture.nativeElement
        .querySelector('[data-testid="simulator-direct-total"]')
        ?.textContent?.trim() ?? '';
    expect(liveAnnouncer.message()).toContain(hybridMonthly);
    expect(liveAnnouncer.message()).toContain(hybridTotal);

    const directSlider = fixture.nativeElement.querySelector(
      '#simulator-direct-value',
    ) as HTMLInputElement | null;
    expect(directSlider).not.toBeNull();

    const beforeSlider = liveAnnouncer.message();
    if (directSlider) {
      directSlider.value = '350000';
      directSlider.dispatchEvent(new Event('input'));
    }
    expect(liveAnnouncer.message()).toBe(beforeSlider);

    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
    fixture.detectChanges();
    const updatedTotal =
      fixture.nativeElement
        .querySelector('[data-testid="simulator-direct-total"]')
        ?.textContent?.trim() ?? '';
    expect(liveAnnouncer.message()).toContain(updatedTotal);

    component.setSimulatorMode('rental');
    fixture.detectChanges();
    const initialRentalNet =
      fixture.nativeElement
        .querySelector('[data-testid="simulator-rental-net"]')
        ?.textContent?.replace('/mês', '')
        .trim() ?? '';
    expect(liveAnnouncer.message()).toContain('Modo locação e renda');
    expect(liveAnnouncer.message()).toContain(initialRentalNet);

    const occupancy75Btn = fixture.nativeElement.querySelector(
      '[data-testid="rental-occupancy-75"]',
    ) as HTMLButtonElement | null;
    expect(occupancy75Btn).not.toBeNull();
    occupancy75Btn?.click();
    fixture.detectChanges();

    const updatedRentalNet =
      fixture.nativeElement
        .querySelector('[data-testid="simulator-rental-net"]')
        ?.textContent?.replace('/mês', '')
        .trim() ?? '';
    const updatedRentalYield =
      fixture.nativeElement
        .querySelector('[data-testid="simulator-rental-yield"]')
        ?.textContent?.replace('a.a.', '')
        .trim() ?? '';
    expect(liveAnnouncer.message()).toContain(updatedRentalNet);
    expect(liveAnnouncer.message()).toContain(updatedRentalYield);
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

  it('binds and updates --slider-progress on both bank financing and direct flow sliders', async () => {
    await fixture.whenStable();

    const bankSlider = fixture.nativeElement.querySelector(
      '#simulator-property-value',
    ) as HTMLInputElement | null;
    expect(bankSlider).not.toBeNull();
    // (500_000 - 250_000) / (2_000_000 - 250_000) * 100 = 14.2857...%
    const initialBankProgress = Number.parseFloat(
      bankSlider?.style.getPropertyValue('--slider-progress') ?? '',
    );
    expect(initialBankProgress).toBeCloseTo((250_000 / 1_750_000) * 100, 3);

    if (bankSlider) {
      bankSlider.value = '1125000';
      bankSlider.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    expect(bankSlider?.style.getPropertyValue('--slider-progress')).toBe('50%');

    fixture.componentRef.setInput('item', MOCK_DIRECT_AND_RENTAL_LAUNCH);
    await fixture.whenStable();

    const directSlider = fixture.nativeElement.querySelector(
      '#simulator-direct-value',
    ) as HTMLInputElement | null;
    expect(directSlider).not.toBeNull();
    // (298_000 - 280_000) / (420_000 - 280_000) * 100 = 12.8571...%
    const initialDirectProgress = Number.parseFloat(
      directSlider?.style.getPropertyValue('--slider-progress') ?? '',
    );
    expect(initialDirectProgress).toBeCloseTo((18_000 / 140_000) * 100, 3);

    if (directSlider) {
      directSlider.value = '350000';
      directSlider.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    expect(directSlider?.style.getPropertyValue('--slider-progress')).toBe('50%');
  });

  it('defines M3 Expressive slider progress, focus tokens, and reduced-motion rules', () => {
    expect(SIMULATOR_RANGE_STYLES).toContain('--slider-progress');
    expect(SIMULATOR_RANGE_STYLES).toContain('::-moz-range-progress');
    expect(SIMULATOR_RANGE_STYLES).toContain('--focus-ring-color');
    expect(SIMULATOR_RANGE_STYLES).toContain('--focus-ring-width');
    expect(SIMULATOR_RANGE_STYLES).toContain('--focus-ring-offset');
    expect(SIMULATOR_RANGE_STYLES).toContain('prefers-reduced-motion: reduce');
  });
});
