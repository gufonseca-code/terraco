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
});
