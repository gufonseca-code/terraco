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

  it('shows separated gross traditional and net short-stay copy and net annual yield label when curtaDuracao is present', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    component.setSimulatorMode('rental');
    await fixture.whenStable();

    const rentalText = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(rentalText).toContain(
      'Referências brutas de locação tradicional no Prado e estimativas líquidas operacionais de locação por temporada com base em Belo Horizonte.',
    );
    expect(rentalText).toContain('Rentabilidade líquida anual (pré-IR)');
  });

  it('shows only gross neighborhood traditional copy in rental header when curtaDuracao is omitted', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    const traditionalOnly: Lancamento = {
      ...brumadinho,
      potencialLocacao: {
        ...brumadinho.potencialLocacao!,
        curtaDuracao: undefined,
      },
    };
    fixture.componentRef.setInput('item', traditionalOnly);
    await fixture.whenStable();

    component.setSimulatorMode('rental');
    await fixture.whenStable();

    const subtitleText = (
      fixture.nativeElement.querySelector('#simulator-heading + p')?.textContent ?? ''
    )
      .replace(/\s+/g, ' ')
      .trim();
    expect(subtitleText).toBe('Referências brutas de locação tradicional no Prado.');
    expect(subtitleText).not.toContain('temporada');
    expect(subtitleText).not.toContain('Belo Horizonte');
    expect(subtitleText).not.toContain('líquidas');
  });
});
