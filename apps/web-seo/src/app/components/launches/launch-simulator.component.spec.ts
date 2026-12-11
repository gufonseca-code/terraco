import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  ParamMap,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import {
  DEFAULT_ANNOUNCE_DEBOUNCE_MS,
  LiveAnnouncerService,
  formatCurrencyBRL,
  type Lancamento,
} from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { calculateDirectFlow } from './launch-simulator.calculations';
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
    planosDisponiveis: ['equal', 'hybrid'],
    planoPadrao: 'equal',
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
    expect(gridGroups.length).toBe(3);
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

  it('derives direct-flow labels, hybrid rows, and WhatsApp URLs for all four published launches', async () => {
    const normalize = (value: string | null | undefined) =>
      (value ?? '').replace(/\s+/g, ' ').trim();

    const cases = [
      {
        slug: 'prime-view',
        defaultHint: 'Padrão da tabela: R$ 484.676',
        balance: 'Condição publicada do saldo (92%)',
        isDualPlan: false,
        initialMonthly: 'R$ 6.122',
        equalLabel: 'Mensais iguais (92%)',
        hybridLabel: 'Mensais (24%) + 1 intermediária + chaves (65%)',
        intermediateLabel: '1 intermediária (mês 10)',
        intermediatePrefix: '1×',
        hasRentalTab: false,
        expectPreLaunchCopy: false,
      },
      {
        slug: 'upside-square',
        defaultHint: 'Padrão da tabela: R$ 596.403',
        balance: 'Condição publicada do saldo (92%)',
        isDualPlan: false,
        initialMonthly: 'R$ 1.612',
        equalLabel: 'Mensais iguais (92%)',
        hybridLabel: 'Mensais (10%) + 5 intermediárias + chaves (68%)',
        intermediateLabel: '5 intermediárias (meses 6, 12, 18, 24 e 30)',
        intermediatePrefix: '5×',
        hasRentalTab: false,
        expectPreLaunchCopy: false,
      },
      {
        slug: 'horizon',
        defaultHint: 'Padrão da tabela: R$ 451.315',
        balance: 'Condição publicada do saldo (95%)',
        isDualPlan: false,
        initialMonthly: 'R$ 4.739',
        equalLabel: 'Mensais iguais (95%)',
        hybridLabel: 'Mensais (21%) + 3 intermediárias + chaves (65%)',
        intermediateLabel: '3 intermediárias (meses 6, 12 e 18)',
        intermediatePrefix: '3×',
        hasRentalTab: false,
        expectPreLaunchCopy: false,
      },
      {
        slug: 'brumadinho-165',
        defaultHint: 'Padrão da tabela: R$ 298 mil',
        balance: 'Modelo de pagamento do saldo (70%)',
        isDualPlan: true,
        initialMonthly: 'R$ 5.794',
        equalLabel: 'Mensais iguais (70%)',
        hybridLabel: 'Mensais (40%) + 2 anuais + chaves (10%)',
        intermediateLabel: '2 anuais (meses 12 e 24)',
        intermediatePrefix: '2×',
        hasRentalTab: true,
        expectPreLaunchCopy: true,
      },
    ];

    for (const testCase of cases) {
      const launch = LANCAMENTOS.find((item) => item.slug === testCase.slug);
      expect(launch).toBeDefined();
      fixture.componentRef.setInput('item', launch!);
      await fixture.whenStable();

      const text = normalize(fixture.nativeElement.textContent);
      expect(text).toContain('Valor de referência da unidade');
      expect(text).toContain(testCase.defaultHint);
      expect(text).toContain(testCase.balance);
      expect(
        normalize(
          fixture.nativeElement.querySelector('[data-testid="simulator-monthly-payment"]')
            ?.textContent,
        ),
      ).toContain(testCase.initialMonthly);

      // Verify tabs: direct + financing always, rental conditional
      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-mode-direct"]'),
      ).not.toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-mode-financing"]'),
      ).not.toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-mode-rental"]') !== null,
      ).toBe(testCase.hasRentalTab);

      if (testCase.isDualPlan) {
        expect(
          fixture.nativeElement.querySelector('[data-testid="direct-plan-readonly"]'),
        ).toBeNull();
        expect(
          normalize(
            fixture.nativeElement.querySelector('[data-testid="direct-plan-equal"]')?.textContent,
          ),
        ).toBe(testCase.equalLabel);
        expect(
          normalize(
            fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]')?.textContent,
          ),
        ).toBe(testCase.hybridLabel);
        expect(
          fixture.nativeElement.querySelector('[data-testid="direct-keys-handoff"]'),
        ).toBeNull();

        // Switch to hybrid mode and check intermediate row + WhatsApp URL
        const hybridBtn = fixture.nativeElement.querySelector(
          '[data-testid="direct-plan-hybrid"]',
        ) as HTMLButtonElement;
        hybridBtn.click();
        await fixture.whenStable();
      } else {
        expect(fixture.nativeElement.querySelector('[data-testid="direct-plan-equal"]')).toBeNull();
        expect(
          fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]'),
        ).toBeNull();
        expect(
          normalize(
            fixture.nativeElement.querySelector('[data-testid="direct-plan-readonly"]')
              ?.textContent,
          ),
        ).toBe(testCase.hybridLabel);
        expect(
          fixture.nativeElement.querySelector('[data-testid="direct-keys-handoff"]'),
        ).not.toBeNull();
      }

      const hybridText = normalize(fixture.nativeElement.textContent);
      expect(hybridText).toContain(testCase.intermediateLabel);
      expect(hybridText).toContain(testCase.intermediatePrefix);

      const waLink = fixture.nativeElement.querySelector(
        '[data-testid="simulator-whatsapp-cta"]',
      ) as HTMLAnchorElement | null;
      const decodedHref = decodeURIComponent(waLink?.getAttribute('href') ?? '');
      expect(decodedHref).toContain(
        testCase.hybridLabel.charAt(0).toLowerCase() + testCase.hybridLabel.slice(1),
      );
      if (testCase.expectPreLaunchCopy) {
        expect(decodedHref).toContain('pré-lançamento a preço de custo');
      } else {
        expect(decodedHref).not.toContain('pré-lançamento a preço de custo');
        expect(decodedHref).toContain('tabela atualizada');
      }
    }
  });

  it('hides intermediate row in hybrid summary when planoHibridoAnuaisMeses is empty', async () => {
    const launchWithoutIntermediates: Lancamento = {
      ...MOCK_DIRECT_AND_RENTAL_LAUNCH,
      slug: 'no-intermediates',
      fluxoDireto: {
        ...MOCK_DIRECT_AND_RENTAL_LAUNCH.fluxoDireto!,
        planoHibridoAnuaisMeses: [],
      },
    };
    fixture.componentRef.setInput('item', launchWithoutIntermediates);
    await fixture.whenStable();

    const hybridBtn = fixture.nativeElement.querySelector(
      '[data-testid="direct-plan-hybrid"]',
    ) as HTMLButtonElement;
    hybridBtn.click();
    await fixture.whenStable();

    const dts = Array.from(fixture.nativeElement.querySelectorAll('dl dt')).map((el) =>
      (el as HTMLElement).textContent?.trim(),
    );
    expect(dts.some((dt) => dt?.includes('intermediária') || dt?.includes('anual'))).toBe(false);
    expect(dts.some((dt) => dt?.includes('Chaves'))).toBe(true);
  });

  it('switches to Financiamento bancário tab with one <h2> heading and announces the mode change', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const financingTab = fixture.nativeElement.querySelector(
      '[data-testid="simulator-mode-financing"]',
    ) as HTMLButtonElement | null;
    expect(financingTab).not.toBeNull();

    component.setSimulatorMode('financing');
    await fixture.whenStable();

    const headings = fixture.nativeElement.querySelectorAll('h2');
    expect(headings.length).toBe(1);
    expect(headings[0]?.textContent?.trim()).toBe('Simule entrada e parcela');
    expect(fixture.nativeElement.querySelector('#simulator-property-value')).not.toBeNull();
    expect(liveAnnouncer.message()).toContain('Modo financiamento bancário.');
    expect(liveAnnouncer.message()).toContain('Parcela estimada de');
  });

  it('updates slider and summary immediately from numeric BRL input and clamps out-of-range values on blur', async () => {
    const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upside);
    await fixture.whenStable();

    const numericInput = fixture.nativeElement.querySelector(
      '[data-testid="simulator-property-value-input"]',
    ) as HTMLInputElement | null;
    const directSlider = fixture.nativeElement.querySelector(
      '#simulator-direct-value',
    ) as HTMLInputElement | null;
    expect(numericInput).not.toBeNull();
    expect(directSlider).not.toBeNull();
    expect(numericInput?.getAttribute('inputmode')).toBe('numeric');

    // Verify adaptive slider uses <= 60 steps on Upside Square
    const step = Number(directSlider?.step ?? 0);
    const span = upside.fluxoDireto!.valorMaximo - upside.fluxoDireto!.valorMinimo;
    expect(Math.ceil(span / step)).toBeLessThanOrEqual(60);

    // Type exact unit price R$ 895.839
    numericInput!.value = '895839';
    numericInput!.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-property-value-display"]')
        ?.textContent?.trim(),
    ).toContain('895.839');

    // Preset chip matching 895839 becomes active
    const preset895 = fixture.nativeElement.querySelector(
      '[data-testid="simulator-price-preset-895839"]',
    ) as HTMLButtonElement | null;
    expect(preset895?.getAttribute('aria-pressed')).toBe('true');

    // Enter out-of-range value above max and blur -> clamps to valorMaximo
    numericInput!.value = '9999999';
    numericInput!.dispatchEvent(new Event('input'));
    numericInput!.dispatchEvent(new Event('blur'));
    await fixture.whenStable();

    expect(numericInput!.value).toContain('1.979.666');
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-property-value-display"]')
        ?.textContent?.trim(),
    ).toContain('1.979.666');
  });

  it('selects exact floor-plan preset price and announces updated estimate immediately', async () => {
    const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upside);
    await fixture.whenStable();

    const presetBtn = fixture.nativeElement.querySelector(
      '[data-testid="simulator-price-preset-895839"]',
    ) as HTMLButtonElement | null;
    expect(presetBtn).not.toBeNull();

    presetBtn?.click();
    await fixture.whenStable();

    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-property-value-display"]')
        ?.textContent?.trim(),
    ).toContain('895.839');
    expect(liveAnnouncer.message()).toContain('Parcela mensal base de');
    expect(liveAnnouncer.message()).toContain('895.839');
  });

  it('toggles glossary popovers on click, closes on Escape, outside click, or opening another term', async () => {
    const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upside);
    await fixture.whenStable();

    const inccTrigger = fixture.nativeElement.querySelector(
      '[data-testid="glossary-trigger-incc"]',
    ) as HTMLButtonElement | null;
    const itbiTrigger = fixture.nativeElement.querySelector(
      '[data-testid="glossary-trigger-itbi"]',
    ) as HTMLButtonElement | null;
    expect(inccTrigger).not.toBeNull();
    expect(itbiTrigger).not.toBeNull();

    // Open INCC popover
    inccTrigger?.click();
    await fixture.whenStable();
    expect(inccTrigger?.getAttribute('aria-expanded')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('[data-testid="glossary-popover-incc"]')?.textContent,
    ).toContain('construção civil');

    // Opening ITBI closes INCC
    itbiTrigger?.click();
    await fixture.whenStable();
    expect(inccTrigger?.getAttribute('aria-expanded')).toBe('false');
    expect(itbiTrigger?.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('[data-testid="glossary-popover-incc"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="glossary-popover-itbi"]')?.textContent,
    ).toContain('imposto municipal');

    // Escape closes active popover
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(itbiTrigger?.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('[data-testid="glossary-popover-itbi"]')).toBeNull();

    // Re-open and close via outside click
    inccTrigger?.click();
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelector('[data-testid="glossary-popover-incc"]'),
    ).not.toBeNull();
    document.body.click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="glossary-popover-incc"]')).toBeNull();
  });

  it('uses plain-language labels and stack-sm responsive groups across direct flow and rental modes', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const directText = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(directText).toContain('Reajuste na obra (INCC)');
    expect(directText).toContain('Sem correção (0%)');
    expect(directText).not.toContain('Nominal (0%)');

    // Payment model group uses stack-sm responsive class
    const paymentGroup = fixture.nativeElement.querySelector(
      '[aria-label="Modelo de pagamento do saldo"]',
    );
    expect(paymentGroup?.classList.contains('terraco-m3-group-stack-sm')).toBe(true);

    // Switch to rental yield mode
    component.setSimulatorMode('rental');
    await fixture.whenStable();

    const rentalText = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(rentalText).toContain('Locação tradicional');
    expect(rentalText).toContain('Locação por temporada');
    expect(rentalText).toContain('Diária média');
    expect(rentalText).not.toContain('Long-stay');
    expect(rentalText).not.toContain('Short-stay');
    expect(rentalText).not.toContain('(ADR)');
    expect(rentalText).toContain('Antes do Imposto de Renda');
    expect(rentalText).toContain('Despesas operacionais');

    const adrGroup = fixture.nativeElement.querySelector('[aria-label="Diária média estimada"]');
    expect(adrGroup?.classList.contains('terraco-m3-group-stack-sm')).toBe(true);

    // Glossary triggers for OpEx, pré-IR, CapEx, STJ 2026 are present
    expect(
      fixture.nativeElement.querySelector('[data-testid="glossary-trigger-opex"]'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="glossary-trigger-pre-ir"]'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="glossary-trigger-capex"]'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="glossary-trigger-stj-2026"]'),
    ).not.toBeNull();
  });

  it('hands off hybrid keys balance from direct flow to bank financing with custom (obra) preset and preserves property value', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    // Prime View opens directly in hybrid mode with keys handoff immediately visible
    expect(fixture.nativeElement.querySelector('[data-testid="direct-plan-equal"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="direct-keys-handoff"]'),
    ).not.toBeNull();

    // Adjust unit value to R$ 600.000
    const directSlider = fixture.nativeElement.querySelector(
      '#simulator-direct-value',
    ) as HTMLInputElement;
    directSlider.value = '600000';
    directSlider.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const handoffBtn = fixture.nativeElement.querySelector(
      '[data-testid="direct-keys-handoff"]',
    ) as HTMLButtonElement | null;
    expect(handoffBtn).not.toBeNull();
    expect(handoffBtn?.closest('dl')).toBeNull();
    expect(handoffBtn?.textContent).not.toContain('→');
    expect(handoffBtn?.querySelector('app-icon svg')).not.toBeNull();

    const directWaLink = fixture.nativeElement.querySelector(
      '[data-testid="simulator-whatsapp-cta"]',
    ) as HTMLAnchorElement | null;
    expect(directWaLink).not.toBeNull();
    expect(
      Boolean(
        directWaLink &&
        handoffBtn &&
        directWaLink.compareDocumentPosition(handoffBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    handoffBtn?.click();
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('financing');
    expect(component.propertyValue()).toBe(600_000);
    expect(component.downPaymentPercent()).toBe(35);
    expect(component.cashDownPayment()).toBe(210_000);
    expect(component.financedAmount()).toBe(390_000);

    // Handoff notice renders and receives keyboard focus
    const handoffNotice = fixture.nativeElement.querySelector(
      '[data-testid="keys-handoff-notice"]',
    ) as HTMLElement | null;
    expect(handoffNotice).not.toBeNull();
    expect(handoffNotice?.getAttribute('tabindex')).toBe('-1');
    expect(handoffNotice?.textContent).toContain('Saldo das chaves transferido do fluxo direto');
    expect(handoffNotice?.textContent).toContain('35% pago na obra');
    expect(handoffNotice?.textContent).toContain('210.000');
    expect(handoffNotice?.textContent).toContain('390.000');
    expect(document.activeElement).toBe(handoffNotice);

    // Custom 35% (obra) option is active alongside 10%, 20%, and 30% presets with proportional grid tracks
    const downPaymentGroup = fixture.nativeElement.querySelector(
      '[aria-label="Percentual de entrada"]',
    ) as HTMLElement | null;
    expect(downPaymentGroup?.classList.contains('terraco-m3-group-grid')).toBe(true);
    expect(
      downPaymentGroup?.classList.contains(
        'sm:grid-cols-[repeat(3,minmax(0,1fr))_minmax(max-content,1.4fr)]',
      ),
    ).toBe(true);

    const customBtn = fixture.nativeElement.querySelector(
      '[data-testid="down-payment-custom"]',
    ) as HTMLButtonElement | null;
    expect(customBtn?.textContent?.trim()).toBe('35% (obra)');
    expect(customBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.querySelector('[data-testid="down-payment-10"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="down-payment-20"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="down-payment-30"]')).not.toBeNull();

    // LiveAnnouncer announces the dedicated keys-transfer summary
    expect(liveAnnouncer.message()).toContain(
      'Saldo das chaves transferido para financiamento bancário',
    );
    expect(liveAnnouncer.message()).toContain('35%');
    expect(liveAnnouncer.message()).toContain('390.000');

    // Selecting a standard preset hides the handoff notice while keeping the 35% (obra) option available to re-select
    const btn20 = fixture.nativeElement.querySelector(
      '[data-testid="down-payment-20"]',
    ) as HTMLButtonElement;
    btn20.click();
    await fixture.whenStable();
    expect(component.downPaymentPercent()).toBe(20);
    expect(btn20.getAttribute('aria-pressed')).toBe('true');
    expect(customBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(fixture.nativeElement.querySelector('[data-testid="keys-handoff-notice"]')).toBeNull();

    customBtn?.click();
    await fixture.whenStable();
    expect(component.downPaymentPercent()).toBe(35);
    const restoredNotice = fixture.nativeElement.querySelector(
      '[data-testid="keys-handoff-notice"]',
    ) as HTMLElement | null;
    expect(restoredNotice).not.toBeNull();
    expect(restoredNotice?.textContent).toContain('35% pago na obra');
    expect(restoredNotice?.textContent).toContain('210.000');
    expect(restoredNotice?.textContent).toContain('390.000');
    expect(restoredNotice?.textContent).not.toContain('FGTS');

    // Selecting FGTS updates the handoff notice to match the live financed amount and includes FGTS in WhatsApp URL
    const fgtsButtons = Array.from(
      fixture.nativeElement.querySelectorAll('[aria-label="Valor estimado de FGTS"] button'),
    ) as HTMLButtonElement[];
    const fgts30k = fgtsButtons.find((btn) => btn.textContent?.trim() === 'R$ 30 mil');
    fgts30k?.click();
    await fixture.whenStable();

    expect(component.financedAmount()).toBe(360_000);
    const fgtsNotice = fixture.nativeElement.querySelector(
      '[data-testid="keys-handoff-notice"]',
    ) as HTMLElement | null;
    expect(fgtsNotice?.textContent).toContain('35% pago na obra');
    expect(fgtsNotice?.textContent).toContain('210.000');
    expect(fgtsNotice?.textContent).toContain('30.000 de FGTS');
    expect(fgtsNotice?.textContent).toContain('360.000');

    const summaryDdValues = Array.from(
      fixture.nativeElement.querySelectorAll('dl dd'),
    ) as HTMLElement[];
    const financedSummaryText = summaryDdValues[1]?.textContent?.trim() ?? '';
    expect(financedSummaryText).toContain('360.000');
    expect(fgtsNotice?.textContent).toContain(financedSummaryText);

    const waLink = fixture.nativeElement.querySelector(
      '[data-testid="simulator-whatsapp-cta"]',
    ) as HTMLAnchorElement | null;
    const decodedHref = decodeURIComponent(waLink?.getAttribute('href') ?? '');
    expect(decodedHref).toContain('600.000');
    expect(decodedHref).toContain('240.000');
    expect(decodedHref).toContain('30.000 de FGTS');
    expect(decodedHref).toContain('30 anos');
    expect(decodedHref).toContain('/mês');
  });

  it('resets prior FGTS selection to 0 on keys-balance handoff so notice and announcement match direct flow', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    // Pre-select FGTS in bank financing mode
    component.setSimulatorMode('financing');
    await fixture.whenStable();
    const fgtsButtons = Array.from(
      fixture.nativeElement.querySelectorAll('[aria-label="Valor estimado de FGTS"] button'),
    ) as HTMLButtonElement[];
    const fgts60k = fgtsButtons.find((btn) => btn.textContent?.trim() === 'R$ 60 mil');
    fgts60k?.click();
    await fixture.whenStable();
    expect(component.fgtsAmount()).toBe(60_000);

    // Return to direct flow (already in published hybrid plan), set R$ 600.000, and hand off keys balance
    component.setSimulatorMode('direct');
    await fixture.whenStable();

    const directSlider = fixture.nativeElement.querySelector(
      '#simulator-direct-value',
    ) as HTMLInputElement;
    directSlider.value = '600000';
    directSlider.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="direct-keys-handoff"]',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(component.fgtsAmount()).toBe(0);
    expect(component.financedAmount()).toBe(390_000);

    const handoffNotice = fixture.nativeElement.querySelector(
      '[data-testid="keys-handoff-notice"]',
    ) as HTMLElement | null;
    expect(handoffNotice).not.toBeNull();
    expect(handoffNotice?.textContent).toContain('210.000');
    expect(handoffNotice?.textContent).toContain('390.000');
    expect(handoffNotice?.textContent).not.toContain('FGTS');
    expect(liveAnnouncer.message()).toContain('390.000');
    expect(liveAnnouncer.message()).toContain('210.000');
  });

  it('shows handoff notice and keeps three flex presets when pre-keys equity matches 10%, 20%, or 30%', async () => {
    for (const equityPercent of [10, 20, 30] as const) {
      const keysPercent = 100 - equityPercent;
      const standardPresetLaunch: Lancamento = {
        ...MOCK_DIRECT_AND_RENTAL_LAUNCH,
        slug: `standard-preset-${equityPercent}`,
        fluxoDireto: {
          ...MOCK_DIRECT_AND_RENTAL_LAUNCH.fluxoDireto!,
          planoHibridoChavesPercentual: keysPercent,
        },
      };

      fixture.componentRef.setInput('item', standardPresetLaunch);
      await fixture.whenStable();

      (
        fixture.nativeElement.querySelector(
          '[data-testid="direct-plan-hybrid"]',
        ) as HTMLButtonElement
      ).click();
      await fixture.whenStable();

      (
        fixture.nativeElement.querySelector(
          '[data-testid="direct-keys-handoff"]',
        ) as HTMLButtonElement
      ).click();
      await fixture.whenStable();

      expect(component.simulatorMode()).toBe('financing');
      expect(component.downPaymentPercent()).toBe(equityPercent);

      const handoffNotice = fixture.nativeElement.querySelector(
        '[data-testid="keys-handoff-notice"]',
      ) as HTMLElement | null;
      expect(handoffNotice).not.toBeNull();
      expect(handoffNotice?.textContent).toContain(`${equityPercent}% pago na obra`);
      expect(document.activeElement).toBe(handoffNotice);

      // No custom (obra) button is added; group stays in flex layout with 3 buttons
      expect(fixture.nativeElement.querySelector('[data-testid="down-payment-custom"]')).toBeNull();
      const downPaymentGroup = fixture.nativeElement.querySelector(
        '[aria-label="Percentual de entrada"]',
      ) as HTMLElement | null;
      expect(downPaymentGroup?.classList.contains('terraco-m3-group')).toBe(true);
      expect(downPaymentGroup?.querySelectorAll('button').length).toBe(3);

      const activePreset = fixture.nativeElement.querySelector(
        `[data-testid="down-payment-${equityPercent}"]`,
      ) as HTMLButtonElement | null;
      expect(activePreset?.getAttribute('aria-pressed')).toBe('true');

      // Switching away hides the handoff notice; clicking the matching preset restores it
      const otherPercent = equityPercent === 20 ? 10 : 20;
      const otherPreset = fixture.nativeElement.querySelector(
        `[data-testid="down-payment-${otherPercent}"]`,
      ) as HTMLButtonElement;
      otherPreset.click();
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('[data-testid="keys-handoff-notice"]')).toBeNull();

      activePreset?.click();
      await fixture.whenStable();
      expect(
        fixture.nativeElement.querySelector('[data-testid="keys-handoff-notice"]')?.textContent,
      ).toContain(`${equityPercent}% pago na obra`);
    }

    // Switching to another launch clears handoff state and hides the notice
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();
    component.setSimulatorMode('financing');
    await fixture.whenStable();

    expect(component.handoffDownPaymentPercent()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="keys-handoff-notice"]')).toBeNull();
  });

  it('applies launch-specific pre-keys equity on Upside Square (32%) and clamps FGTS on Brumadinho 165 (90%)', async () => {
    const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upside);
    await fixture.whenStable();

    // Upside Square opens in hybrid mode with keys handoff immediately visible
    (
      fixture.nativeElement.querySelector(
        '[data-testid="direct-keys-handoff"]',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('financing');
    expect(component.downPaymentPercent()).toBe(32);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="down-payment-custom"]')
        ?.textContent?.trim(),
    ).toBe('32% (obra)');

    // Switching to Brumadinho 165 resets handoff state; handing off 10% keys sets 90% down payment and clamps FGTS to 0
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('direct');
    expect(component.handoffDownPaymentPercent()).toBeNull();
    expect(component.downPaymentPercent()).toBe(20);

    (
      fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="direct-keys-handoff"]',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('financing');
    expect(component.downPaymentPercent()).toBe(90);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="down-payment-custom"]')
        ?.textContent?.trim(),
    ).toBe('90% (obra)');

    const fgtsButtons = Array.from(
      fixture.nativeElement.querySelectorAll('[aria-label="Valor estimado de FGTS"] button'),
    ) as HTMLButtonElement[];
    const fgts30k = fgtsButtons.find((btn) => btn.textContent?.trim() === 'R$ 30 mil');
    fgts30k?.click();
    await fixture.whenStable();
    expect(component.fgtsAmount()).toBe(0);

    const brumadinhoNotice = fixture.nativeElement.querySelector(
      '[data-testid="keys-handoff-notice"]',
    ) as HTMLElement | null;
    expect(brumadinhoNotice).not.toBeNull();
    expect(brumadinhoNotice?.textContent).toContain('90% pago na obra');
    expect(brumadinhoNotice?.textContent).not.toContain('FGTS');
    const brumadinhoFinancedDd = (
      Array.from(fixture.nativeElement.querySelectorAll('dl dd')) as HTMLElement[]
    )[1]?.textContent?.trim();
    expect(brumadinhoFinancedDd).toBeTruthy();
    expect(brumadinhoNotice?.textContent).toContain(brumadinhoFinancedDd!);
  });

  it('hides keys-balance handoff button when planoHibridoChavesPercentual is 0', async () => {
    const noKeysLaunch: Lancamento = {
      ...MOCK_DIRECT_AND_RENTAL_LAUNCH,
      slug: 'no-keys-balloon',
      fluxoDireto: {
        ...MOCK_DIRECT_AND_RENTAL_LAUNCH.fluxoDireto!,
        planoHibridoChavesPercentual: 0,
      },
    };
    fixture.componentRef.setInput('item', noKeysLaunch);
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[data-testid="direct-keys-handoff"]')).toBeNull();
  });

  it('propagates 5% INCC compounding on Upside Square handoff (R$ 471.392) and across all four launches', async () => {
    const normalize = (value: string | null | undefined) =>
      (value ?? '').replace(/\s+/g, ' ').trim();

    const expectedCases = [
      { slug: 'upside-square', termMonths: 37, expectedFinanced: 471_392 },
      { slug: 'prime-view', termMonths: 19 },
      { slug: 'horizon', termMonths: 20 },
      { slug: 'brumadinho-165', termMonths: 36, expectedFinanced: 34_497 },
    ];

    for (const testCase of expectedCases) {
      const launch = LANCAMENTOS.find((item) => item.slug === testCase.slug)!;
      const fluxo = launch.fluxoDireto!;
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const hybridBtn = fixture.nativeElement.querySelector(
        '[data-testid="direct-plan-hybrid"]',
      ) as HTMLButtonElement | null;
      if (hybridBtn) {
        hybridBtn.click();
        await fixture.whenStable();
      }
      const nominalFlow = calculateDirectFlow({
        propertyValue: fluxo.valorPadrao,
        planType: 'hybrid',
        termMonths: testCase.termMonths,
        inccRate: 0,
        config: fluxo,
      });
      const projectedFlow = calculateDirectFlow({
        propertyValue: fluxo.valorPadrao,
        planType: 'hybrid',
        termMonths: testCase.termMonths,
        inccRate: fluxo.inccSimuladoAnual,
        config: fluxo,
      });

      const getKeysRow = () => {
        const dd = fixture.nativeElement.querySelector(
          '[data-testid="simulator-direct-keys"]',
        ) as HTMLElement | null;
        const dt = dd?.previousElementSibling as HTMLElement | null;
        return {
          label: normalize(dt?.textContent),
          value: normalize(dd?.textContent),
        };
      };

      // At 0% INCC: nominal keys label and value
      const nominalKeys = getKeysRow();
      expect(nominalKeys.label).toBe(`Chaves (mês ${testCase.termMonths})`);
      expect(nominalKeys.value).toBe(normalize(formatCurrencyBRL(nominalFlow.keysBalloon)));

      // Activate 5% INCC: projected keys label and compounded value
      (
        fixture.nativeElement.querySelector('[data-testid="direct-incc-5"]') as HTMLButtonElement
      ).click();
      await fixture.whenStable();

      const projectedKeys = getKeysRow();
      expect(projectedKeys.label).toBe(`Chaves projetadas (mês ${testCase.termMonths})`);
      expect(projectedKeys.value).toBe(
        normalize(formatCurrencyBRL(projectedFlow.projectedKeysBalloon)),
      );
      if (testCase.expectedFinanced !== undefined) {
        expect(projectedKeys.value).toBe(normalize(formatCurrencyBRL(testCase.expectedFinanced)));
      }

      // Toggling back to 0% INCC restores nominal label and value
      (
        fixture.nativeElement.querySelector('[data-testid="direct-incc-0"]') as HTMLButtonElement
      ).click();
      await fixture.whenStable();

      const restoredNominalKeys = getKeysRow();
      expect(restoredNominalKeys.label).toBe(`Chaves (mês ${testCase.termMonths})`);
      expect(restoredNominalKeys.value).toBe(normalize(formatCurrencyBRL(nominalFlow.keysBalloon)));

      // Re-activate 5% INCC before verifying bank handoff
      (
        fixture.nativeElement.querySelector('[data-testid="direct-incc-5"]') as HTMLButtonElement
      ).click();
      await fixture.whenStable();

      (
        fixture.nativeElement.querySelector(
          '[data-testid="direct-keys-handoff"]',
        ) as HTMLButtonElement
      ).click();
      await fixture.whenStable();

      expect(component.simulatorMode()).toBe('financing');
      if (testCase.expectedFinanced !== undefined) {
        expect(component.financedAmount()).toBe(testCase.expectedFinanced);
      }

      const noticeText = normalize(
        fixture.nativeElement.querySelector('[data-testid="keys-handoff-notice"]')?.textContent,
      );
      expect(noticeText).toContain('INCC de 5% a.a.');
      expect(noticeText).toContain(`(${testCase.termMonths} meses)`);
      expect(liveAnnouncer.message()).toContain('INCC de 5% a.a.');
      expect(liveAnnouncer.message()).toContain(`${testCase.termMonths} meses`);

      const waLink = fixture.nativeElement.querySelector(
        '[data-testid="simulator-whatsapp-cta"]',
      ) as HTMLAnchorElement | null;
      const decodedHref = decodeURIComponent(waLink?.getAttribute('href') ?? '');
      expect(decodedHref).toContain('INCC simulado de 5% a.a.');
      expect(decodedHref).toContain(`${testCase.termMonths} meses`);
    }
  });

  it('does not truncate Upside Square maximum unit price compounded above R$ 2.000.000 on handoff', async () => {
    const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upside);
    await fixture.whenStable();

    const hybridBtn = fixture.nativeElement.querySelector(
      '[data-testid="direct-plan-hybrid"]',
    ) as HTMLButtonElement | null;
    if (hybridBtn) {
      hybridBtn.click();
      await fixture.whenStable();
    }
    (
      fixture.nativeElement.querySelector('[data-testid="direct-incc-5"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    const maxPreset = fixture.nativeElement.querySelector(
      `[data-testid="simulator-price-preset-${upside.fluxoDireto!.valorMaximo}"]`,
    ) as HTMLButtonElement | null;
    expect(maxPreset).not.toBeNull();
    maxPreset?.click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="direct-keys-handoff"]',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    const expectedCompounded = Math.round(
      upside.fluxoDireto!.valorMaximo * Math.pow(1.05, 37 / 12),
    );
    expect(expectedCompounded).toBeGreaterThan(2_000_000);
    expect(component.propertyValue()).toBe(expectedCompounded);

    const bankSlider = fixture.nativeElement.querySelector(
      '#simulator-property-value',
    ) as HTMLInputElement | null;
    expect(Number(bankSlider?.max)).toBe(expectedCompounded);
  });

  it('defaults safely to hybrid-only read-only mode when planosDisponiveis and planoPadrao are omitted', async () => {
    const legacyFluxo = { ...MOCK_DIRECT_AND_RENTAL_LAUNCH.fluxoDireto! };
    delete (legacyFluxo as { planosDisponiveis?: unknown }).planosDisponiveis;
    delete (legacyFluxo as { planoPadrao?: unknown }).planoPadrao;

    const legacyLaunch: Lancamento = {
      ...MOCK_DIRECT_AND_RENTAL_LAUNCH,
      slug: 'legacy-unmigrated',
      fluxoDireto: legacyFluxo,
    };

    fixture.componentRef.setInput('item', legacyLaunch);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[data-testid="direct-plan-equal"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]')).toBeNull();
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="direct-plan-readonly"]')
        ?.textContent?.trim(),
    ).toBe('Mensais (40%) + 2 anuais + chaves (10%)');
    expect(
      fixture.nativeElement.querySelector('[data-testid="direct-keys-handoff"]'),
    ).not.toBeNull();
  });
  it('announces the resolved default plan when switching back to the direct tab', async () => {
    const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upside);
    await fixture.whenStable();

    component.setSimulatorMode('financing');
    await fixture.whenStable();
    component.setSimulatorMode('direct');
    await fixture.whenStable();

    expect(liveAnnouncer.message()).toContain('Modo fluxo direto.');
    expect(liveAnnouncer.message()).toContain('1.612');
    expect(liveAnnouncer.message()).not.toContain('14.829');

    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    component.setSimulatorMode('financing');
    await fixture.whenStable();
    component.setSimulatorMode('direct');
    await fixture.whenStable();

    expect(liveAnnouncer.message()).toContain('Modo fluxo direto.');
    expect(liveAnnouncer.message()).toContain('5.794');

    // After switching to hybrid plan and 5% INCC, returning to direct announces the persisted values
    (
      fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-incc-5"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    component.setSimulatorMode('financing');
    await fixture.whenStable();
    component.setSimulatorMode('direct');
    await fixture.whenStable();

    expect(liveAnnouncer.message()).toContain('Modo fluxo direto.');
    expect(liveAnnouncer.message()).toContain('3.311');
    expect(liveAnnouncer.message()).toContain('Total projetado com INCC');
    expect(liveAnnouncer.message()).not.toContain('5.794');
  });

  it('disables ineligible FGTS presets with cap notice on Brumadinho 165 (90%) and restores nominal value and FGTS on standard preset', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-incc-5"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="direct-keys-handoff"]',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(component.propertyValue()).toBe(344_972);
    expect(component.cashDownPayment()).toBe(310_475);
    expect(component.financedAmount()).toBe(34_497);

    const fgts0 = fixture.nativeElement.querySelector(
      '[data-testid="fgts-preset-0"]',
    ) as HTMLButtonElement;
    const fgts30k = fixture.nativeElement.querySelector(
      '[data-testid="fgts-preset-30000"]',
    ) as HTMLButtonElement;
    const fgts60k = fixture.nativeElement.querySelector(
      '[data-testid="fgts-preset-60000"]',
    ) as HTMLButtonElement;
    const fgts100k = fixture.nativeElement.querySelector(
      '[data-testid="fgts-preset-100000"]',
    ) as HTMLButtonElement;

    expect(fgts0.disabled).toBe(false);
    expect(fgts0.getAttribute('aria-disabled')).toBeNull();
    expect(fgts0.getAttribute('aria-pressed')).toBe('true');

    for (const btn of [fgts30k, fgts60k, fgts100k]) {
      expect(btn.disabled).toBe(true);
      expect(btn.getAttribute('aria-disabled')).toBe('true');
      expect(btn.getAttribute('aria-pressed')).toBe('false');
    }

    const capNotice = fixture.nativeElement.querySelector(
      '[data-testid="fgts-cap-notice"]',
    ) as HTMLElement | null;
    expect(capNotice).not.toBeNull();
    expect(capNotice?.textContent?.trim()).toBe(
      'FGTS indisponível: a entrada de 90% na obra já supera o limite combinado de 80%.',
    );

    // Switching back to standard 20% preset clears handoff notice, restores nominal value, and re-enables FGTS buttons
    const btn20 = fixture.nativeElement.querySelector(
      '[data-testid="down-payment-20"]',
    ) as HTMLButtonElement;
    btn20.click();
    await fixture.whenStable();

    expect(component.downPaymentPercent()).toBe(20);
    expect(component.propertyValue()).toBe(brumadinho.fluxoDireto!.valorPadrao);
    expect(fixture.nativeElement.querySelector('[data-testid="keys-handoff-notice"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="fgts-cap-notice"]')).toBeNull();

    for (const btn of [fgts0, fgts30k, fgts60k, fgts100k]) {
      expect(btn.disabled).toBe(false);
      expect(btn.getAttribute('aria-disabled')).toBeNull();
    }
  });

  it('mounts zero rental yield simulators on direct and financing tabs and exactly one bound instance on rental tab', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165');
    expect(brumadinho).toBeDefined();

    fixture.componentRef.setInput('item', brumadinho!);
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('direct');
    expect(fixture.nativeElement.querySelectorAll('app-launch-rental-yield-simulator').length).toBe(
      0,
    );

    component.setSimulatorMode('financing');
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('financing');
    expect(fixture.nativeElement.querySelectorAll('app-launch-rental-yield-simulator').length).toBe(
      0,
    );

    component.setSimulatorMode('rental');
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('rental');
    const mountedSimulators = fixture.nativeElement.querySelectorAll(
      'app-launch-rental-yield-simulator',
    );
    expect(mountedSimulators.length).toBe(1);

    const shortStay = brumadinho!.potencialLocacao!.curtaDuracao!;
    const altOccupancy = shortStay.ocupacoesOpcoesPct.find(
      (value) => value !== shortStay.ocupacaoPadraoPct,
    )!;
    (
      fixture.nativeElement.querySelector(
        `[data-testid="rental-occupancy-${altOccupancy}"]`,
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(component.rentalOccupancyPct()).toBe(altOccupancy);
    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-rental-net"]')?.textContent,
    ).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-rental-yield"]')?.textContent,
    ).toBeTruthy();
  });

  it('preserves all 4 direct flow inputs and calculated total across tab switches without duplicate testids', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const customPrice = 420_000;
    component.directPropertyValue.set(customPrice);
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    const altTerm = brumadinho.fluxoDireto!.prazosMeses[1]!;
    (
      fixture.nativeElement.querySelector(
        `[data-testid="direct-term-${altTerm}"]`,
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-incc-5"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    const expectedMonthly = fixture.nativeElement
      .querySelector('[data-testid="simulator-monthly-payment"]')
      ?.textContent?.trim();
    const expectedTotal = fixture.nativeElement
      .querySelector('[data-testid="simulator-direct-total"]')
      ?.textContent?.trim();

    // Round-trip via financing
    component.setSimulatorMode('financing');
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="simulator-monthly-payment"]').length,
    ).toBe(1);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="simulator-whatsapp-cta"]').length,
    ).toBe(1);

    component.setSimulatorMode('direct');
    await fixture.whenStable();

    expect(component.directPropertyValue()).toBe(customPrice);
    expect(component.directPlanType()).toBe('hybrid');
    expect(component.directTermMonths()).toBe(altTerm);
    expect(component.directInccRate()).toBe(brumadinho.fluxoDireto!.inccSimuladoAnual);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-monthly-payment"]')
        ?.textContent?.trim(),
    ).toBe(expectedMonthly);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-direct-total"]')
        ?.textContent?.trim(),
    ).toBe(expectedTotal);
    expect(liveAnnouncer.message()).toContain('Modo fluxo direto.');
    expect(liveAnnouncer.message()).toContain(`${altTerm} meses`);
    expect(liveAnnouncer.message()).toContain('Total projetado com INCC');
    expect(liveAnnouncer.message()).toContain(expectedTotal!);

    // Round-trip via rental
    component.setSimulatorMode('rental');
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="simulator-monthly-payment"]').length,
    ).toBe(0);

    component.setSimulatorMode('direct');
    await fixture.whenStable();

    expect(component.directPropertyValue()).toBe(customPrice);
    expect(component.directPlanType()).toBe('hybrid');
    expect(component.directTermMonths()).toBe(altTerm);
    expect(component.directInccRate()).toBe(brumadinho.fluxoDireto!.inccSimuladoAnual);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-direct-total"]')
        ?.textContent?.trim(),
    ).toBe(expectedTotal);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="simulator-monthly-payment"]').length,
    ).toBe(1);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="simulator-whatsapp-cta"]').length,
    ).toBe(1);
  });

  it('preserves direct flow configuration after keys-balance handoff and returning to direct tab', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const customPrice = 380_000;
    component.directPropertyValue.set(customPrice);
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-plan-hybrid"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    const altTerm = brumadinho.fluxoDireto!.prazosMeses[1]!;
    (
      fixture.nativeElement.querySelector(
        `[data-testid="direct-term-${altTerm}"]`,
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector('[data-testid="direct-incc-5"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="direct-keys-handoff"]',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('financing');

    component.setSimulatorMode('direct');
    await fixture.whenStable();

    expect(component.directPropertyValue()).toBe(customPrice);
    expect(component.directPlanType()).toBe('hybrid');
    expect(component.directTermMonths()).toBe(altTerm);
    expect(component.directInccRate()).toBe(brumadinho.fluxoDireto!.inccSimuladoAnual);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="direct-plan-hybrid"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      fixture.nativeElement
        .querySelector(`[data-testid="direct-term-${altTerm}"]`)
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="direct-incc-5"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('preserves all 3 rental inputs and yield announcement on Brumadinho 165 across tab switches', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    const shortStay = brumadinho.potencialLocacao!.curtaDuracao!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    component.setSimulatorMode('rental');
    await fixture.whenStable();

    const altAcquisition = shortStay.valoresReferenciaOpcoes.find(
      (value) => value !== shortStay.valorReferenciaPadrao,
    )!;
    const altAdr = shortStay.diariasOpcoes.find((value) => value !== shortStay.diariaMediaBh)!;
    const altOccupancy = shortStay.ocupacoesOpcoesPct.find(
      (value) => value !== shortStay.ocupacaoPadraoPct,
    )!;

    component.rentalAcquisitionValue.set(altAcquisition);
    component.rentalAdr.set(altAdr);
    await fixture.whenStable();

    (
      fixture.nativeElement.querySelector(
        `[data-testid="rental-occupancy-${altOccupancy}"]`,
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    const expectedNet = fixture.nativeElement
      .querySelector('[data-testid="simulator-rental-net"]')
      ?.textContent?.trim();
    const expectedYield = fixture.nativeElement
      .querySelector('[data-testid="simulator-rental-yield"]')
      ?.textContent?.trim();

    // Round-trip via direct
    component.setSimulatorMode('direct');
    await fixture.whenStable();
    component.setSimulatorMode('rental');
    await fixture.whenStable();

    expect(component.rentalAcquisitionValue()).toBe(altAcquisition);
    expect(component.rentalAdr()).toBe(altAdr);
    expect(component.rentalOccupancyPct()).toBe(altOccupancy);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-rental-net"]')
        ?.textContent?.trim(),
    ).toBe(expectedNet);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-rental-yield"]')
        ?.textContent?.trim(),
    ).toBe(expectedYield);
    expect(liveAnnouncer.message()).toContain('Modo locação e renda.');
    expect(liveAnnouncer.message()).toContain(expectedYield!.replace(' a.a.', ''));

    // Round-trip via financing
    component.setSimulatorMode('financing');
    await fixture.whenStable();
    component.setSimulatorMode('rental');
    await fixture.whenStable();

    expect(component.rentalAcquisitionValue()).toBe(altAcquisition);
    expect(component.rentalAdr()).toBe(altAdr);
    expect(component.rentalOccupancyPct()).toBe(altOccupancy);
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="simulator-rental-yield"]')
        ?.textContent?.trim(),
    ).toBe(expectedYield);
  });

  it('resets all lifted direct flow, bank financing, and rental signals when item changes to another launch', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;

    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    // Mutate all 3 tabs on brumadinho-165
    component.directPropertyValue.set(420_000);
    component.directPlanType.set('hybrid');
    component.directTermMonths.set(brumadinho.fluxoDireto!.prazosMeses[1]!);
    component.directInccRate.set(brumadinho.fluxoDireto!.inccSimuladoAnual);
    component.propertyValue.set(600_000);
    component.downPaymentPercent.set(30);
    component.fgtsAmount.set(30_000);
    component.termYears.set(20);
    component.rentalAcquisitionValue.set(450_000);
    component.rentalAdr.set(400);
    component.rentalOccupancyPct.set(70);
    await fixture.whenStable();

    // Switch item to prime-view
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('direct');
    expect(component.directPropertyValue()).toBe(primeView.fluxoDireto!.valorPadrao);
    expect(component.directPlanType()).toBe(primeView.fluxoDireto!.planoPadrao);
    expect(component.directTermMonths()).toBe(primeView.fluxoDireto!.prazosMeses[0]);
    expect(component.directInccRate()).toBe(0);

    expect(component.propertyValue()).toBe(primeView.precoAPartirDe);
    expect(component.downPaymentPercent()).toBe(20);
    expect(component.fgtsAmount()).toBe(0);
    expect(component.termYears()).toBe(30);

    expect(component.rentalAcquisitionValue()).toBe(319_000);
    expect(component.rentalAdr()).toBe(344);
    expect(component.rentalOccupancyPct()).toBe(56);
  });

  it('renders rental tab with fallback defaults when potencialLocacao defines longaDuracao without curtaDuracao', async () => {
    const longStayOnlyLaunch: Lancamento = {
      ...MOCK_DIRECT_AND_RENTAL_LAUNCH,
      slug: 'long-stay-only-launch',
      potencialLocacao: {
        longaDuracao: [
          {
            configuracao: 'Studio mobiliado',
            mensalBruto: 3_200,
            anualBruto: 38_400,
          },
        ],
        avisoConformidade: 'Valores indicativos.',
      },
    };

    fixture.componentRef.setInput('item', longStayOnlyLaunch);
    await fixture.whenStable();

    expect(component.rentalAcquisitionValue()).toBe(319_000);
    expect(component.rentalAdr()).toBe(344);
    expect(component.rentalOccupancyPct()).toBe(56);
    expect(fixture.nativeElement.querySelectorAll('app-launch-rental-yield-simulator').length).toBe(
      0,
    );

    component.setSimulatorMode('rental');
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelectorAll('app-launch-rental-yield-simulator').length).toBe(
      1,
    );
    const rentalText = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(rentalText).toContain('Locação tradicional');
    expect(rentalText).not.toContain('Locação por temporada');
  });

  it('resets simulatorMode to direct and unmounts the rental panel when switching from a launch with potencialLocacao to one without it', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;

    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    component.setSimulatorMode('rental');
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('rental');
    expect(fixture.nativeElement.querySelectorAll('app-launch-rental-yield-simulator').length).toBe(
      1,
    );
    expect(fixture.nativeElement.querySelector('[ngtabpanel][value="rental"]')).not.toBeNull();

    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    expect(component.simulatorMode()).toBe('direct');
    expect(fixture.nativeElement.querySelectorAll('app-launch-rental-yield-simulator').length).toBe(
      0,
    );
    expect(fixture.nativeElement.querySelector('[ngtabpanel][value="rental"]')).toBeNull();
  });

  it('toggles between Tabela SAC and Tabela Price and updates first/last installments and WhatsApp link', async () => {
    await fixture.whenStable();

    const sacBtn = fixture.nativeElement.querySelector(
      '[data-testid="amortization-sac"]',
    ) as HTMLButtonElement | null;
    const priceBtn = fixture.nativeElement.querySelector(
      '[data-testid="amortization-price"]',
    ) as HTMLButtonElement | null;
    expect(sacBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(priceBtn?.getAttribute('aria-pressed')).toBe('false');

    const sacFirstText = fixture.nativeElement
      .querySelector('[data-testid="simulator-monthly-payment"]')
      ?.textContent?.trim();
    const sacLastEl = fixture.nativeElement.querySelector(
      '[data-testid="simulator-last-payment"]',
    ) as HTMLElement | null;
    expect(sacLastEl).not.toBeNull();
    expect(sacLastEl?.textContent).toContain('Última parcela estimada');

    priceBtn?.click();
    await fixture.whenStable();

    expect(component.amortizationSystem()).toBe('price');
    expect(priceBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(sacBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-last-payment"]'),
    ).toBeNull();

    const priceMonthlyText = fixture.nativeElement
      .querySelector('[data-testid="simulator-monthly-payment"]')
      ?.textContent?.trim();
    expect(priceMonthlyText).not.toBe(sacFirstText);

    const waLink = fixture.nativeElement.querySelector(
      '[data-testid="simulator-whatsapp-cta"]',
    ) as HTMLAnchorElement | null;
    const decodedHref = decodeURIComponent(waLink?.getAttribute('href') ?? '');
    expect(decodedHref).toContain('Tabela Price');
    expect(decodedHref).toContain('9,99% a.a.');
    expect(decodedHref).toContain('24.000');
  });

  it('supports custom down payment, FGTS, term, and annual interest rate inputs while enforcing the 80% cap', async () => {
    await fixture.whenStable();

    const downInput = fixture.nativeElement.querySelector(
      '[data-testid="down-payment-input"]',
    ) as HTMLInputElement;
    const fgtsInput = fixture.nativeElement.querySelector(
      '[data-testid="fgts-amount-input"]',
    ) as HTMLInputElement;
    const termInput = fixture.nativeElement.querySelector(
      '[data-testid="term-years-input"]',
    ) as HTMLInputElement;
    const rateInput = fixture.nativeElement.querySelector(
      '[data-testid="interest-rate-input"]',
    ) as HTMLInputElement;

    // 25% down payment, R$ 45.000 FGTS, 15 years, 10,5% a.a.
    downInput.value = '25';
    downInput.dispatchEvent(new Event('input'));
    downInput.dispatchEvent(new Event('blur'));

    fgtsInput.value = '45000';
    fgtsInput.dispatchEvent(new Event('input'));
    fgtsInput.dispatchEvent(new Event('blur'));

    termInput.value = '15';
    termInput.dispatchEvent(new Event('input'));
    termInput.dispatchEvent(new Event('blur'));

    rateInput.value = '10,5';
    rateInput.dispatchEvent(new Event('input'));
    rateInput.dispatchEvent(new Event('blur'));
    await fixture.whenStable();

    expect(component.downPaymentPercent()).toBe(25);
    expect(component.fgtsAmount()).toBe(45_000);
    expect(component.termYears()).toBe(15);
    expect(component.annualInterestRate()).toBeCloseTo(0.105, 5);
    expect(component.financedAmount()).toBe(330_000);

    // Out-of-range term and rate clamp cleanly on blur
    termInput.value = '5';
    termInput.dispatchEvent(new Event('blur'));
    rateInput.value = '25';
    rateInput.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(component.termYears()).toBe(10);
    expect(component.annualInterestRate()).toBe(0.18);

    // Typing FGTS beyond 80% combined cap clamps to maxFgts and shows fgtsCapNotice
    fgtsInput.value = '350000';
    fgtsInput.dispatchEvent(new Event('input'));
    fgtsInput.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(component.fgtsAmount()).toBe(275_000);
    expect(
      fixture.nativeElement.querySelector('[data-testid="fgts-cap-notice"]')?.textContent,
    ).toContain('80%');
  });

  it('displays BH closing costs and opens/closes ITBI, SAC, and Price glossary popovers', async () => {
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-closing-itbi"]')?.textContent,
    ).toContain('15.000');
    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-closing-registro"]')
        ?.textContent,
    ).toContain('6.000');
    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-closing-vistoria"]')
        ?.textContent,
    ).toContain('3.000');
    expect(
      fixture.nativeElement.querySelector('[data-testid="simulator-total-cash-needed"]')
        ?.textContent,
    ).toContain('124.000');

    for (const term of ['sac', 'price', 'itbi'] as const) {
      const trigger = fixture.nativeElement.querySelector(
        `[data-testid="glossary-trigger-${term}"]`,
      ) as HTMLButtonElement | null;
      expect(trigger).not.toBeNull();
      trigger?.click();
      await fixture.whenStable();
      expect(trigger?.getAttribute('aria-expanded')).toBe('true');
      expect(
        fixture.nativeElement.querySelector(`[data-testid="glossary-popover-${term}"]`),
      ).not.toBeNull();
    }

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="glossary-popover-itbi"]')).toBeNull();
  });

  it('copies plain-text summary and shareable URL with LiveAnnouncerService confirmation', async () => {
    await fixture.whenStable();

    const writeTextMock = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      const copySummaryBtn = fixture.nativeElement.querySelector(
        '[data-testid="simulator-copy-summary"]',
      ) as HTMLButtonElement | null;
      const copyLinkBtn = fixture.nativeElement.querySelector(
        '[data-testid="simulator-copy-link"]',
      ) as HTMLButtonElement | null;
      expect(copySummaryBtn).not.toBeNull();
      expect(copyLinkBtn).not.toBeNull();

      copySummaryBtn?.click();
      await fixture.whenStable();
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const copiedSummary = writeTextMock.mock.calls[0]?.[0] as string;
      expect(copiedSummary).toContain('Prime View (Estoril)');
      expect(copiedSummary).toContain('Tabela SAC');
      expect(copiedSummary).toContain('ITBI');
      expect(liveAnnouncer.message()).toContain('Resumo da simulação copiado.');

      copyLinkBtn?.click();
      await fixture.whenStable();
      expect(writeTextMock).toHaveBeenCalledTimes(2);
      const copiedUrl = writeTextMock.mock.calls[1]?.[0] as string;
      const urlParams = new URL(copiedUrl).searchParams;
      expect(urlParams.get('modo')).toBe('financiamento');
      expect(urlParams.get('valor')).toBe('500000');
      expect(urlParams.get('entrada')).toBe('20');
      expect(urlParams.get('fgts')).toBe('0');
      expect(urlParams.get('prazo')).toBe('30');
      expect(urlParams.get('sistema')).toBe('sac');
      expect(urlParams.get('juros')).toBe('9.99');
      expect(liveAnnouncer.message()).toContain('Link da simulação copiado.');
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it('restores exact bank financing state from URL query parameters on load', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LaunchSimulatorComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                modo: 'financiamento',
                valor: '650000',
                entrada: '25',
                fgts: '45000',
                prazo: '25',
                sistema: 'price',
                juros: '10.5',
              }),
            },
          },
        },
      ],
    });

    const restoredFixture = TestBed.createComponent(LaunchSimulatorComponent);
    const restoredComponent = restoredFixture.componentInstance;
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    restoredFixture.componentRef.setInput('item', primeView);
    await restoredFixture.whenStable();

    expect(restoredComponent.simulatorMode()).toBe('financing');
    expect(restoredComponent.propertyValue()).toBe(650_000);
    expect(restoredComponent.downPaymentPercent()).toBe(25);
    expect(restoredComponent.fgtsAmount()).toBe(45_000);
    expect(restoredComponent.termYears()).toBe(25);
    expect(restoredComponent.amortizationSystem()).toBe('price');
    expect(restoredComponent.annualInterestRate()).toBeCloseTo(0.105, 5);
  });

  describe('reactive route-driven URL state synchronization', () => {
    function setupRoutedSimulator(initialParams: Record<string, string> = {}) {
      const queryParamMap$ = new BehaviorSubject<ParamMap>(convertToParamMap(initialParams));
      const routeMock = {
        snapshot: {
          get queryParamMap(): ParamMap {
            return queryParamMap$.value;
          },
        },
        queryParamMap: queryParamMap$.asObservable(),
      };

      const navigateSpy = vi.fn(
        async (
          _commands: unknown[],
          extras?: {
            queryParams?: Record<string, string | null>;
            queryParamsHandling?: string;
            replaceUrl?: boolean;
          },
        ) => {
          const current: Record<string, string> = {};
          for (const key of queryParamMap$.value.keys) {
            const val = queryParamMap$.value.get(key);
            if (val !== null) current[key] = val;
          }
          const next = extras?.queryParamsHandling === 'merge' ? { ...current } : {};
          for (const [key, value] of Object.entries(extras?.queryParams ?? {})) {
            if (value === null || value === undefined) {
              delete next[key];
            } else {
              next[key] = value;
            }
          }
          queryParamMap$.next(convertToParamMap(next));
          return true;
        },
      );

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [LaunchSimulatorComponent],
        providers: [
          provideZonelessChangeDetection(),
          { provide: ActivatedRoute, useValue: routeMock },
          { provide: Router, useValue: { navigate: navigateSpy } },
        ],
      });

      const routedFixture = TestBed.createComponent(LaunchSimulatorComponent);
      return {
        fixture: routedFixture,
        component: routedFixture.componentInstance,
        queryParamMap$,
        navigateSpy,
      };
    }

    it('falls back to Fluxo direto and normalizes URL for unsupported ?modo=locacao on launches without rental study', async () => {
      for (const slug of ['prime-view', 'upside-square', 'horizon'] as const) {
        const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
        const {
          fixture: routedFixture,
          component: routedComponent,
          queryParamMap$,
          navigateSpy,
        } = setupRoutedSimulator({ modo: 'locacao', utm_source: 'instagram' });

        routedFixture.componentRef.setInput('item', launch);
        await routedFixture.whenStable();

        expect(routedComponent.simulatorMode()).toBe('direct');
        expect(
          routedFixture.nativeElement.querySelector('#simulator-heading')?.textContent?.trim(),
        ).toBe('Simule fluxo direto com a incorporadora');
        expect(
          routedFixture.nativeElement.querySelector('app-launch-direct-flow-simulator'),
        ).not.toBeNull();
        expect(navigateSpy).toHaveBeenCalledTimes(1);
        expect(navigateSpy).toHaveBeenCalledWith(
          [],
          expect.objectContaining({
            queryParams: {
              modo: 'direto',
              valor: null,
              entrada: null,
              fgts: null,
              prazo: null,
              sistema: null,
              juros: null,
            },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          }),
        );
        expect(queryParamMap$.value.get('modo')).toBe('direto');
        expect(queryParamMap$.value.get('utm_source')).toBe('instagram');
      }
    });

    it('falls back to Financiamento bancário and normalizes URL when ?modo=locacao includes financing params', async () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const {
        fixture: routedFixture,
        component: routedComponent,
        queryParamMap$,
        navigateSpy,
      } = setupRoutedSimulator({ modo: 'locacao', valor: '600000' });

      routedFixture.componentRef.setInput('item', primeView);
      await routedFixture.whenStable();

      expect(routedComponent.simulatorMode()).toBe('financing');
      expect(routedComponent.propertyValue()).toBe(600_000);
      expect(
        routedFixture.nativeElement.querySelector('#simulator-heading')?.textContent?.trim(),
      ).toBe('Simule entrada e parcela');
      expect(
        routedFixture.nativeElement.querySelector('app-launch-bank-financing-simulator'),
      ).not.toBeNull();
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(queryParamMap$.value.get('modo')).toBe('financiamento');
      expect(queryParamMap$.value.get('valor')).toBe('600000');
    });

    it('resolves ?modo=direto and ?modo=locacao to financing on a launch without fluxoDireto', async () => {
      for (const requestedMode of ['direto', 'locacao'] as const) {
        const {
          fixture: routedFixture,
          component: routedComponent,
          queryParamMap$,
        } = setupRoutedSimulator({ modo: requestedMode });

        routedFixture.componentRef.setInput('item', MOCK_LAUNCH);
        await routedFixture.whenStable();

        expect(routedComponent.simulatorMode()).toBe('financing');
        expect(
          routedFixture.nativeElement.querySelector('app-launch-bank-financing-simulator'),
        ).not.toBeNull();
        expect(queryParamMap$.value.get('modo')).toBe('financiamento');
      }
    });

    it('clears financing query params on tab switch to direct or rental while preserving UTMs', async () => {
      const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
      const {
        fixture: routedFixture,
        component: routedComponent,
        queryParamMap$,
      } = setupRoutedSimulator({ utm_source: 'google' });

      routedFixture.componentRef.setInput('item', brumadinho);
      await routedFixture.whenStable();

      routedComponent.setSimulatorMode('financing');
      await routedFixture.whenStable();
      routedComponent.propertyValue.set(650_000);
      routedComponent.syncBankFinancingUrl();
      await routedFixture.whenStable();

      expect(queryParamMap$.value.get('modo')).toBe('financiamento');
      expect(queryParamMap$.value.get('valor')).toBe('650000');
      expect(queryParamMap$.value.get('utm_source')).toBe('google');

      routedComponent.setSimulatorMode('direct');
      await routedFixture.whenStable();

      expect(queryParamMap$.value.get('modo')).toBe('direto');
      for (const key of ['valor', 'entrada', 'fgts', 'prazo', 'sistema', 'juros']) {
        expect(queryParamMap$.value.get(key)).toBeNull();
      }
      expect(queryParamMap$.value.get('utm_source')).toBe('google');

      routedComponent.setSimulatorMode('financing');
      await routedFixture.whenStable();
      expect(queryParamMap$.value.get('valor')).toBe('650000');

      routedComponent.setSimulatorMode('rental');
      await routedFixture.whenStable();

      expect(queryParamMap$.value.get('modo')).toBe('locacao');
      for (const key of ['valor', 'entrada', 'fgts', 'prazo', 'sistema', 'juros']) {
        expect(queryParamMap$.value.get(key)).toBeNull();
      }
      expect(queryParamMap$.value.get('utm_source')).toBe('google');
    });

    it('immediately syncs URL on keys-balance handoff without clearing handoffContext via echo', async () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const {
        fixture: routedFixture,
        component: routedComponent,
        queryParamMap$,
      } = setupRoutedSimulator({ utm_campaign: 'prime' });

      routedFixture.componentRef.setInput('item', primeView);
      await routedFixture.whenStable();

      routedComponent.onKeysBalanceHandoff({
        propertyValue: 600_000,
        nominalPropertyValue: 600_000,
        downPaymentPercent: 35,
        inccRate: 0,
        termMonths: 19,
      });
      await routedFixture.whenStable();

      expect(routedComponent.simulatorMode()).toBe('financing');
      expect(routedComponent.handoffContext()).not.toBeNull();
      expect(queryParamMap$.value.get('modo')).toBe('financiamento');
      expect(queryParamMap$.value.get('valor')).toBe('600000');
      expect(queryParamMap$.value.get('entrada')).toBe('35');
      expect(queryParamMap$.value.get('fgts')).toBe('0');
      expect(queryParamMap$.value.get('utm_campaign')).toBe('prime');
    });

    it('restores target mode and financing values across client-side navigation without remounting', async () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
      const horizon = LANCAMENTOS.find((item) => item.slug === 'horizon')!;

      const {
        fixture: routedFixture,
        component: routedComponent,
        queryParamMap$,
      } = setupRoutedSimulator();

      routedFixture.componentRef.setInput('item', primeView);
      await routedFixture.whenStable();
      expect(routedComponent.simulatorMode()).toBe('direct');

      // Navigate client-side to /lancamentos/brumadinho-165?modo=locacao
      queryParamMap$.next(convertToParamMap({ modo: 'locacao' }));
      routedFixture.componentRef.setInput('item', brumadinho);
      await routedFixture.whenStable();

      expect(routedComponent.simulatorMode()).toBe('rental');
      expect(
        routedFixture.nativeElement.querySelector('app-launch-rental-yield-simulator'),
      ).not.toBeNull();

      // Navigate client-side to /lancamentos/horizon?modo=financiamento&valor=700000&sistema=price
      routedFixture.componentRef.setInput('item', horizon);
      queryParamMap$.next(
        convertToParamMap({ modo: 'financiamento', valor: '700000', sistema: 'price' }),
      );
      await routedFixture.whenStable();

      expect(routedComponent.simulatorMode()).toBe('financing');
      expect(routedComponent.propertyValue()).toBe(700_000);
      expect(routedComponent.amortizationSystem()).toBe('price');
      expect(
        routedFixture.nativeElement.querySelector('app-launch-bank-financing-simulator'),
      ).not.toBeNull();
    });

    it('suppresses self-initiated URL echoes so concurrent user edits are not overwritten', async () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const queryParamMap$ = new BehaviorSubject<ParamMap>(
        convertToParamMap({ modo: 'financiamento', valor: '500000' }),
      );
      const pendingResolvers: (() => void)[] = [];
      const navigateSpy = vi.fn(
        (
          _commands: unknown[],
          extras?: {
            queryParams?: Record<string, string | null>;
          },
        ) =>
          new Promise<boolean>((resolve) => {
            pendingResolvers.push(() => {
              const next: Record<string, string> = {};
              for (const [key, value] of Object.entries(extras?.queryParams ?? {})) {
                if (value !== null) next[key] = value;
              }
              queryParamMap$.next(convertToParamMap(next));
              resolve(true);
            });
          }),
      );

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [LaunchSimulatorComponent],
        providers: [
          provideZonelessChangeDetection(),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: { queryParamMap: queryParamMap$.value },
              queryParamMap: queryParamMap$.asObservable(),
            },
          },
          { provide: Router, useValue: { navigate: navigateSpy } },
        ],
      });

      const routedFixture = TestBed.createComponent(LaunchSimulatorComponent);
      const routedComponent = routedFixture.componentInstance;
      routedFixture.componentRef.setInput('item', primeView);
      await routedFixture.whenStable();

      // First user edit triggers async URL write for 610_000
      routedComponent.propertyValue.set(610_000);
      routedComponent.syncBankFinancingUrl();

      // User immediately edits again to 620_000 before first navigation resolves
      routedComponent.propertyValue.set(620_000);
      routedComponent.syncBankFinancingUrl();

      // First navigation emits echo with valor=610000 -> must NOT overwrite 620_000
      pendingResolvers[0]?.();
      await Promise.resolve();
      expect(routedComponent.propertyValue()).toBe(620_000);

      pendingResolvers[1]?.();
      await routedFixture.whenStable();
      expect(routedComponent.propertyValue()).toBe(620_000);
    });
  });
});
