import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LANCAMENTOS, type Lancamento } from '../../core';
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

function getLaunchBySlug(slug: string): Lancamento {
  const found = LANCAMENTOS.find((item) => item.slug === slug);
  if (!found) {
    throw new Error(`Launch not found in LANCAMENTOS: ${slug}`);
  }
  return found;
}

function decodeWhatsAppMessage(href: string): string {
  const url = new URL(href);
  return url.searchParams.get('text') ?? '';
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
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

  describe('direct-flow copy derived from launch config', () => {
    it('renders Prime View direct-flow terms with singular balloon and neutral WhatsApp closing', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('prime-view'));
      await fixture.whenStable();

      const text = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      const rangeInput = fixture.nativeElement.querySelector(
        '#simulator-direct-value',
      ) as HTMLInputElement;

      expect(text).toContain('Valor de referência da unidade');
      expect(text).not.toContain('Valor de referência do studio');
      expect(rangeInput.getAttribute('aria-label')).toBe(
        'Valor de referência da unidade para simulação direta',
      );
      expect(text).toContain('Padrão do estudo: R$ 484.676');
      expect(text).toContain('Modelo de pagamento do saldo (92%)');
      expect(text).toContain('Mensais iguais (92%)');
      expect(text).toContain('Mensais (24%) + 1 anual + chaves');

      component.selectDirectPlan('hybrid');
      await fixture.whenStable();

      const hybridText = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(hybridText).toContain('1 anual (mês 10)');
      expect(hybridText).toContain('1× R$ 14.540');
      expect(hybridText).toContain('Chaves (mês 19)');

      const message = decodeWhatsAppMessage(component.whatsappDirectFlowHref());
      expect(message).toContain('plano mensais (24%) + 1 anual + chaves em 19 meses');
      expect(message).toContain(
        'Gostaria de conferir a tabela atualizada e as condições oficiais do fluxo direto.',
      );
      expect(message).not.toContain('pré-lançamento a preço de custo');
    });

    it('renders Upside Square direct-flow terms with 5 balloons and neutral WhatsApp closing', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('upside-square'));
      await fixture.whenStable();

      const text = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(text).toContain('Padrão do estudo: R$ 596.403');
      expect(text).toContain('Modelo de pagamento do saldo (92%)');
      expect(text).toContain('Mensais iguais (92%)');
      expect(text).toContain('Mensais (10%) + 5 anuais + chaves');

      component.selectDirectPlan('hybrid');
      await fixture.whenStable();

      const hybridText = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(hybridText).toContain('5 anuais (meses 6, 12, 18, 24 e 30)');
      expect(hybridText).toContain('5× R$ 16.699');
      expect(hybridText).toContain('Chaves (mês 37)');

      const message = decodeWhatsAppMessage(component.whatsappDirectFlowHref());
      expect(message).toContain('plano mensais (10%) + 5 anuais + chaves em 37 meses');
      expect(message).not.toContain('pré-lançamento a preço de custo');
    });

    it('renders Horizon direct-flow terms with 95% balance, 3 balloons, and neutral WhatsApp closing', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('horizon'));
      await fixture.whenStable();

      const text = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(text).toContain('Padrão do estudo: R$ 451.315');
      expect(text).toContain('Modelo de pagamento do saldo (95%)');
      expect(text).toContain('Mensais iguais (95%)');
      expect(text).toContain('Mensais (21%) + 3 anuais + chaves');

      component.selectDirectPlan('hybrid');
      await fixture.whenStable();

      const hybridText = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(hybridText).toContain('3 anuais (meses 6, 12 e 18)');
      expect(hybridText).toContain('3× R$ 13.539');
      expect(hybridText).toContain('Chaves (mês 20)');

      const message = decodeWhatsAppMessage(component.whatsappDirectFlowHref());
      expect(message).toContain('plano mensais (21%) + 3 anuais + chaves em 20 meses');
      expect(message).not.toContain('pré-lançamento a preço de custo');
    });

    it('renders Brumadinho 165 compact price, 70% balance, 2 balloons, and custom pre-launch WhatsApp closing', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('brumadinho-165'));
      await fixture.whenStable();

      const text = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(text).toContain('Padrão do estudo: R$ 298 mil');
      expect(text).toContain('Modelo de pagamento do saldo (70%)');
      expect(text).toContain('Mensais iguais (70%)');
      expect(text).toContain('Mensais (40%) + 2 anuais + chaves');

      component.selectDirectPlan('hybrid');
      await fixture.whenStable();

      const hybridText = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(hybridText).toContain('2 anuais (meses 12 e 24)');
      expect(hybridText).toContain('2× R$ 29.800');
      expect(hybridText).toContain('Chaves (mês 36)');

      const message = decodeWhatsAppMessage(component.whatsappDirectFlowHref());
      expect(message).toContain('plano mensais (40%) + 2 anuais + chaves em 36 meses');
      expect(message).toContain(
        'Gostaria de conferir a tabela oficial de pré-lançamento a preço de custo.',
      );
    });

    it('hides balloon and keys rows when zero and formats custom INCC rates dynamically', async () => {
      const customLaunch: Lancamento = {
        ...MOCK_LAUNCH,
        slug: 'custom-direct',
        nome: 'Custom Direct',
        fluxoDireto: {
          modelo: 'Compra direta com a incorporadora',
          valorPadrao: 350000,
          valorMinimo: 300000,
          valorMaximo: 500000,
          passo: 5000,
          sinalPercentual: 20,
          sinalParcelas: 2,
          prazosMeses: [24],
          planoHibridoMensalPercentual: 80,
          planoHibridoAnualPercentual: 0,
          planoHibridoAnuaisMeses: [],
          planoHibridoChavesPercentual: 0,
          inccSimuladoAnual: 0.065,
          observacao: 'Simulação teste.',
        },
      };

      fixture.componentRef.setInput('item', customLaunch);
      await fixture.whenStable();

      component.selectDirectPlan('hybrid');
      component.selectDirectInccRate(0.065);
      await fixture.whenStable();

      const text = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(text).toContain('Padrão do estudo: R$ 350 mil');
      expect(text).toContain('Modelo de pagamento do saldo (80%)');
      expect(text).toContain('Mensais (80%)');
      expect(text).not.toContain('anual');
      expect(text).not.toContain('anuais');
      expect(text).not.toContain('Chaves (mês');
      expect(text).toContain('6,5% a.a. (simulado)');
      expect(text).toContain('Total projetado (INCC 6,5% a.a.)');

      const message = decodeWhatsAppMessage(component.whatsappDirectFlowHref());
      expect(message).toContain('plano mensais (80%) em 24 meses');
      expect(message).toContain('INCC simulado 6,5% a.a.');
    });
  });

  describe('unified mode switcher and value synchronization', () => {
    it('shows Fluxo direto and Financiamento e FGTS chips on all four published launches', async () => {
      for (const slug of ['prime-view', 'upside-square', 'horizon', 'brumadinho-165']) {
        fixture.componentRef.setInput('item', getLaunchBySlug(slug));
        await fixture.whenStable();

        const directChip = fixture.nativeElement.querySelector(
          '[data-testid="simulator-mode-direct"]',
        ) as HTMLButtonElement | null;
        const financingChip = fixture.nativeElement.querySelector(
          '[data-testid="simulator-mode-financing"]',
        ) as HTMLButtonElement | null;
        const rentalChip = fixture.nativeElement.querySelector(
          '[data-testid="simulator-mode-rental"]',
        ) as HTMLButtonElement | null;

        expect(directChip?.textContent?.trim()).toBe('Fluxo direto');
        expect(financingChip?.textContent?.trim()).toBe('Financiamento e FGTS');
        if (slug === 'brumadinho-165') {
          expect(rentalChip?.textContent?.trim()).toBe('Locação e renda');
        } else {
          expect(rentalChip).toBeNull();
        }
      }
    });

    it('switches to Financiamento e FGTS, renders mortgage controls, and synchronizes clamped property values', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('upside-square'));
      await fixture.whenStable();

      component.directPropertyValue.set(750_000);
      await fixture.whenStable();

      const financingChip = fixture.nativeElement.querySelector(
        '[data-testid="simulator-mode-financing"]',
      ) as HTMLButtonElement;
      financingChip.click();
      await fixture.whenStable();

      expect(component.activeMode()).toBe('financing');
      expect(component.propertyValue()).toBe(750_000);

      const text = normalizeWhitespace(fixture.nativeElement.textContent ?? '');
      expect(text).toContain('Entrada em recursos próprios');
      expect(text).toContain('Uso de FGTS');
      expect(text).toContain('Prazo de financiamento');
      expect(text).toContain('20 anos');
      expect(text).toContain('30 anos');
      expect(text).toContain('35 anos');
      expect(text).toContain('Renda familiar sugerida');

      // Out-of-range financing value (2_000_000 > Upside Square max 1_979_666) clamps when returning to direct mode
      component.propertyValue.set(2_000_000);
      const directChip = fixture.nativeElement.querySelector(
        '[data-testid="simulator-mode-direct"]',
      ) as HTMLButtonElement;
      directChip.click();
      await fixture.whenStable();

      expect(component.activeMode()).toBe('direct');
      expect(component.directPropertyValue()).toBe(1_979_666);

      // Out-of-range lower financing value (250_000 < Upside Square min 596_403) clamps to min
      financingChip.click();
      await fixture.whenStable();
      component.propertyValue.set(250_000);
      directChip.click();
      await fixture.whenStable();

      expect(component.directPropertyValue()).toBe(596_403);
    });
  });

  describe('expired table detection', () => {
    it('shows warm-toned warning banner with WhatsApp link for Upside Square expired table (30/11/2026)', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('upside-square'));
      await fixture.whenStable();

      const banner = fixture.nativeElement.querySelector(
        '[data-testid="simulator-expired-table-banner"]',
      ) as HTMLElement | null;
      const whatsappLink = fixture.nativeElement.querySelector(
        '[data-testid="simulator-expired-table-whatsapp"]',
      ) as HTMLAnchorElement | null;

      expect(banner).not.toBeNull();
      expect(banner?.getAttribute('role')).toBe('status');
      expect(normalizeWhitespace(banner?.textContent ?? '')).toContain(
        'Tabela nº 03/2026 vencida em 30/11/2026',
      );
      expect(whatsappLink?.textContent?.trim()).toBe('Pedir tabela vigente no WhatsApp');
      expect(decodeWhatsAppMessage(whatsappLink?.href ?? '')).toContain('30/11/2026');
    });

    it('does not show expired banner when tabelaValidaAte is in the future or omitted', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('prime-view'));
      await fixture.whenStable();
      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-expired-table-banner"]'),
      ).toBeNull();

      fixture.componentRef.setInput('item', getLaunchBySlug('brumadinho-165'));
      await fixture.whenStable();
      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-expired-table-banner"]'),
      ).toBeNull();
    });

    it('falls back to parsing válida até DD/MM/YYYY from observacao for legacy Firestore records', async () => {
      const legacyLaunch: Lancamento = {
        ...MOCK_LAUNCH,
        slug: 'legacy-expired',
        nome: 'Legacy Launch',
        fluxoDireto: {
          modelo: 'Compra direta com a incorporadora',
          valorPadrao: 400_000,
          valorMinimo: 350_000,
          valorMaximo: 600_000,
          passo: 5_000,
          sinalPercentual: 10,
          sinalParcelas: 1,
          prazosMeses: [24],
          planoHibridoMensalPercentual: 40,
          planoHibridoAnualPercentual: 10,
          planoHibridoAnuaisMeses: [12],
          planoHibridoChavesPercentual: 40,
          inccSimuladoAnual: 0.05,
          observacao: 'Baseada na Tabela nº 02/2026 (válida até 15/10/2026).',
        },
      };

      fixture.componentRef.setInput('item', legacyLaunch);
      await fixture.whenStable();

      const banner = fixture.nativeElement.querySelector(
        '[data-testid="simulator-expired-table-banner"]',
      ) as HTMLElement | null;
      expect(banner).not.toBeNull();
      expect(normalizeWhitespace(banner?.textContent ?? '')).toContain(
        'Tabela nº 02/2026 vencida em 15/10/2026',
      );
    });

    it('keeps the expiration banner visible when switching from Fluxo direto to Financiamento e FGTS', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('upside-square'));
      await fixture.whenStable();

      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-expired-table-banner"]'),
      ).not.toBeNull();

      const financingChip = fixture.nativeElement.querySelector(
        '[data-testid="simulator-mode-financing"]',
      ) as HTMLButtonElement;
      financingChip.click();
      await fixture.whenStable();

      expect(component.activeMode()).toBe('financing');
      const banner = fixture.nativeElement.querySelector(
        '[data-testid="simulator-expired-table-banner"]',
      ) as HTMLElement | null;
      const whatsappLink = fixture.nativeElement.querySelector(
        '[data-testid="simulator-expired-table-whatsapp"]',
      ) as HTMLAnchorElement | null;

      expect(banner).not.toBeNull();
      expect(banner?.getAttribute('role')).toBe('status');
      expect(normalizeWhitespace(banner?.textContent ?? '')).toContain(
        'Tabela nº 03/2026 vencida em 30/11/2026',
      );
      expect(decodeWhatsAppMessage(whatsappLink?.href ?? '')).toContain('30/11/2026');

      // Valid future launch in financing mode must not render banner
      fixture.componentRef.setInput('item', getLaunchBySlug('prime-view'));
      await fixture.whenStable();
      component.setSimulatorMode('financing');
      await fixture.whenStable();
      expect(
        fixture.nativeElement.querySelector('[data-testid="simulator-expired-table-banner"]'),
      ).toBeNull();
    });
  });

  describe('accessible numeric inputs, slider aria-valuetext, and live regions', () => {
    it('synchronizes direct numeric input, clamps out-of-range values on blur, and exposes BRL aria-valuetext', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('upside-square'));
      await fixture.whenStable();

      const slider = fixture.nativeElement.querySelector(
        '#simulator-direct-value',
      ) as HTMLInputElement;
      const numericInput = fixture.nativeElement.querySelector(
        '[data-testid="simulator-direct-value-input"]',
      ) as HTMLInputElement;

      expect(slider.getAttribute('aria-valuetext')).toContain('R$');
      expect(slider.getAttribute('aria-valuetext')).toContain('596.403');

      numericInput.value = '750000';
      numericInput.dispatchEvent(new Event('input'));
      await fixture.whenStable();

      expect(component.directPropertyValue()).toBe(750_000);
      expect(slider.getAttribute('aria-valuetext')).toContain('750.000');

      numericInput.value = '9999999';
      numericInput.dispatchEvent(new Event('blur'));
      await fixture.whenStable();

      expect(component.directPropertyValue()).toBe(1_979_666);
      expect(numericInput.value).toContain('1.979.666');

      numericInput.value = '100000';
      numericInput.dispatchEvent(new Event('blur'));
      await fixture.whenStable();

      expect(component.directPropertyValue()).toBe(596_403);
      expect(numericInput.value).toContain('596.403');
    });

    it('synchronizes financing numeric input, clamps out-of-range values on blur, and exposes BRL aria-valuetext', async () => {
      fixture.componentRef.setInput('item', MOCK_LAUNCH);
      await fixture.whenStable();

      const slider = fixture.nativeElement.querySelector(
        '#simulator-property-value',
      ) as HTMLInputElement;
      const numericInput = fixture.nativeElement.querySelector(
        '[data-testid="simulator-financing-value-input"]',
      ) as HTMLInputElement;

      expect(slider.getAttribute('aria-valuetext')).toContain('R$');
      expect(slider.getAttribute('aria-valuetext')).toContain('500.000');

      numericInput.value = '850000';
      numericInput.dispatchEvent(new Event('input'));
      await fixture.whenStable();

      expect(component.propertyValue()).toBe(850_000);
      expect(slider.getAttribute('aria-valuetext')).toContain('850.000');

      numericInput.value = '50000';
      numericInput.dispatchEvent(new Event('blur'));
      await fixture.whenStable();

      expect(component.propertyValue()).toBe(250_000);
      expect(numericInput.value).toContain('250.000');
    });

    it('renders aria-live="polite" and aria-atomic="true" on summary containers across all three modes', async () => {
      fixture.componentRef.setInput('item', getLaunchBySlug('brumadinho-165'));
      await fixture.whenStable();

      const assertLiveRegion = () => {
        const liveRegion = fixture.nativeElement.querySelector(
          '[aria-live="polite"][aria-atomic="true"]',
        ) as HTMLElement | null;
        expect(liveRegion).not.toBeNull();
      };

      // Direct mode
      assertLiveRegion();

      // Financing mode
      component.setSimulatorMode('financing');
      await fixture.whenStable();
      assertLiveRegion();

      // Rental mode
      component.setSimulatorMode('rental');
      await fixture.whenStable();
      assertLiveRegion();
    });

    it('renders valid dt and two dd elements with zero p elements in the long-stay description list', async () => {
      const launch = getLaunchBySlug('brumadinho-165');
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      component.setSimulatorMode('rental');
      await fixture.whenStable();

      const headings = Array.from(
        fixture.nativeElement.querySelectorAll('h3') as NodeListOf<HTMLHeadingElement>,
      );
      const longStayHeading = headings.find((h) =>
        (h.textContent ?? '').includes('Locação tradicional (Long-stay)'),
      );
      expect(longStayHeading).toBeDefined();

      const longStaySection = longStayHeading?.closest('.space-y-3');
      const dl = longStaySection?.querySelector('dl');
      expect(dl).not.toBeNull();

      const groups = Array.from(dl?.querySelectorAll(':scope > div') ?? []);
      expect(groups.length).toBeGreaterThan(0);

      for (const group of groups) {
        expect(group.querySelectorAll(':scope > p').length).toBe(0);
        expect(group.querySelectorAll(':scope > dt').length).toBe(1);
        expect(group.querySelectorAll(':scope > dd').length).toBe(2);
      }
    });
  });
});
