import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  BRL_CURRENCY_FORMATTER,
  type Lancamento,
  type LancamentoSummary,
  toLancamentoSummary,
} from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import {
  LaunchComparisonTableComponent,
  formatComparisonPricePerSqm,
  getLaunchMinimumDownPayment,
} from './launch-comparison-table.component';

function normalizeSpaces(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('LaunchComparisonTableComponent', () => {
  const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
  const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
  const horizon = LANCAMENTOS.find((item) => item.slug === 'horizon')!;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchComparisonTableComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
  });

  describe('formatComparisonPricePerSqm', () => {
    it('returns explicit precoMetroQuadrado when present', () => {
      expect(formatComparisonPricePerSqm(brumadinho)).toBe('Ref. R$ 10.630/m²');
    });

    it('computes approximate R$/m² from precoAPartirDe and minArea when precoMetroQuadrado is absent', () => {
      const expected = `Aprox. ${BRL_CURRENCY_FORMATTER.format(484676 / 49.38)}/m²`;
      expect(formatComparisonPricePerSqm(primeView)).toBe(expected);
      expect(normalizeSpaces(formatComparisonPricePerSqm(primeView))).toBe('Aprox. R$ 9.815/m²');
    });

    it('falls back to Sob consulta when price or valid area is missing instead of NaN or Infinity', () => {
      const noPrice: LancamentoSummary = {
        ...toLancamentoSummary(primeView),
        precoAPartirDe: undefined,
      };
      const zeroPrice: LancamentoSummary = {
        ...toLancamentoSummary(primeView),
        precoAPartirDe: 0,
      };
      const invalidArea: LancamentoSummary = {
        ...toLancamentoSummary(primeView),
        metragem: 'Sob consulta',
      };
      const zeroArea: LancamentoSummary = {
        ...toLancamentoSummary(primeView),
        metragem: '0 m²',
      };

      expect(formatComparisonPricePerSqm(noPrice)).toBe('Sob consulta');
      expect(formatComparisonPricePerSqm(zeroPrice)).toBe('Sob consulta');
      expect(formatComparisonPricePerSqm(invalidArea)).toBe('Sob consulta');
      expect(formatComparisonPricePerSqm(zeroArea)).toBe('Sob consulta');
    });
  });

  describe('getLaunchMinimumDownPayment', () => {
    it('returns entradaMinima for hydrated launches and undefined for summaries or non-positive values', () => {
      expect(getLaunchMinimumDownPayment(primeView)).toBe(primeView.entradaMinima);
      expect(getLaunchMinimumDownPayment(toLancamentoSummary(primeView))).toBeUndefined();
      expect(
        getLaunchMinimumDownPayment({
          ...primeView,
          entradaMinima: 0,
        }),
      ).toBeUndefined();
    });
  });

  it('renders Estágio, Preço por m², and Entrada mínima rows for compared launches', async () => {
    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [primeView, brumadinho]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const stageRow = host.querySelector('[data-testid="comparison-row-estagio"]');
    const pricePerSqmRow = host.querySelector('[data-testid="comparison-row-preco-m2"]');
    const downPaymentRow = host.querySelector('[data-testid="comparison-row-entrada"]');

    expect(stageRow?.textContent).toContain('Estágio');
    expect(stageRow?.textContent).toContain(primeView.badge);
    expect(stageRow?.textContent).toContain(brumadinho.badge);

    expect(pricePerSqmRow?.textContent).toContain('Preço por m²');
    expect(normalizeSpaces(pricePerSqmRow?.textContent ?? '')).toContain('Aprox. R$ 9.815/m²');
    expect(pricePerSqmRow?.textContent).toContain('Ref. R$ 10.630/m²');

    expect(downPaymentRow?.textContent).toContain('Entrada mínima');
    expect(normalizeSpaces(downPaymentRow?.textContent ?? '')).toContain('R$ 38.774');
    expect(normalizeSpaces(downPaymentRow?.textContent ?? '')).toContain('R$ 89.400');
  });

  it('shows skeleton loaders for Entrada mínima and Preço por m² while hydrating unhydrated summaries and falls back safely once cleared', async () => {
    const unhydratedSummary: LancamentoSummary = {
      ...toLancamentoSummary(primeView),
      precoAPartirDe: undefined,
    };

    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [unhydratedSummary]);
    fixture.componentRef.setInput('hydratingSlugs', new Set([unhydratedSummary.slug]));
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="comparison-skeleton-entrada"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="comparison-skeleton-preco-m2"]')).not.toBeNull();

    fixture.componentRef.setInput('hydratingSlugs', new Set<string>());
    await fixture.whenStable();

    expect(host.querySelector('[data-testid="comparison-skeleton-entrada"]')).toBeNull();
    expect(host.querySelector('[data-testid="comparison-skeleton-preco-m2"]')).toBeNull();
    expect(host.querySelector('[data-testid="comparison-row-entrada"]')?.textContent).toContain(
      'Sob consulta',
    );
    expect(host.querySelector('[data-testid="comparison-row-preco-m2"]')?.textContent).toContain(
      'Sob consulta',
    );
  });

  it('hides the differences toggle when fewer than 2 launches are compared', async () => {
    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [primeView]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="comparison-diff-toggle"]')).toBeNull();
  });

  it('hides identical rows and highlights differing rows when the differences toggle is enabled', async () => {
    const cloneWithSameStageAndPrice: Lancamento = {
      ...primeView,
      slug: 'prime-view-b',
      nome: 'Prime View B',
      quartos: '3 quartos com suíte',
    };

    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [primeView, cloneWithSameStageAndPrice]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const toggle = host.querySelector(
      '[data-testid="comparison-diff-toggle"]',
    ) as HTMLButtonElement | null;
    expect(toggle).not.toBeNull();
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelector('[data-testid="comparison-row-estagio"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="comparison-row-quartos"]')).not.toBeNull();

    toggle?.click();
    await fixture.whenStable();

    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    // Identical rows are hidden
    expect(host.querySelector('[data-testid="comparison-row-estagio"]')).toBeNull();
    expect(host.querySelector('[data-testid="comparison-row-preco"]')).toBeNull();
    expect(host.querySelector('[data-testid="comparison-row-entrada"]')).toBeNull();
    // Differing row remains visible and highlighted
    const quartosRow = host.querySelector('[data-testid="comparison-row-quartos"]');
    expect(quartosRow).not.toBeNull();
    expect(quartosRow?.getAttribute('data-row-diff')).toBe('true');
  });

  it('shows a helpful notice when all compared rows are identical and differences toggle is active', async () => {
    const identicalClone: Lancamento = {
      ...horizon,
      slug: 'horizon-copy',
      nome: 'Horizon Copy',
    };

    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [horizon, identicalClone]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const toggle = host.querySelector(
      '[data-testid="comparison-diff-toggle"]',
    ) as HTMLButtonElement;
    toggle.click();
    await fixture.whenStable();

    expect(host.querySelector('[data-testid="comparison-no-differences"]')).not.toBeNull();
  });

  it('renders a visually hidden caption, clean launch-name column headers, and an overview tbody row with images, neighborhoods, and Remover buttons', async () => {
    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [primeView, brumadinho]);
    fixture.componentRef.setInput('caption', 'Comparativo de lançamentos salvos');
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const caption = host.querySelector('table > caption');
    expect(caption).not.toBeNull();
    expect(caption?.classList.contains('sr-only')).toBe(true);
    expect(caption?.textContent?.trim()).toBe('Comparativo de lançamentos salvos');

    const headerCells = Array.from(host.querySelectorAll('thead th[scope="col"]'));
    expect(headerCells.length).toBe(3);
    expect(headerCells[0]?.textContent?.trim()).toBe('Comparativo');
    expect(headerCells[1]?.textContent?.trim()).toBe(primeView.nome);
    expect(headerCells[2]?.textContent?.trim()).toBe(brumadinho.nome);

    for (const launchHeader of headerCells.slice(1)) {
      expect(launchHeader.querySelectorAll('a').length).toBe(1);
      expect(launchHeader.querySelector('img')).toBeNull();
      expect(launchHeader.querySelector('button')).toBeNull();
      expect(launchHeader.querySelector('p')).toBeNull();
    }

    const firstBodyRow = host.querySelector('tbody > tr');
    expect(firstBodyRow?.getAttribute('data-testid')).toBe('desktop-comparison-thumbnails');
    const overviewRowHeader = firstBodyRow?.querySelector('th[scope="row"]');
    expect(overviewRowHeader?.textContent?.trim()).toBe('Visão geral');
    expect(overviewRowHeader?.querySelector('.sr-only')?.textContent?.trim()).toBe('Visão geral');

    const overviewCells = Array.from(firstBodyRow?.querySelectorAll('td') ?? []);
    expect(overviewCells.length).toBe(2);
    expect(overviewCells[0]?.querySelector('img')).not.toBeNull();
    expect(overviewCells[0]?.textContent).toContain(primeView.bairro);
    expect(overviewCells[0]?.querySelector('button[aria-label^="Remover "]')).not.toBeNull();
    expect(overviewCells[1]?.querySelector('img')).not.toBeNull();
    expect(overviewCells[1]?.textContent).toContain(brumadinho.bairro);
    expect(overviewCells[1]?.querySelector('button[aria-label^="Remover "]')).not.toBeNull();
  });

  it('renders sticky thead column headers and overview row with singular Detalhes vs plural Comparativo copy and stickyBgClass', async () => {
    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [primeView]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const thumbRow = host.querySelector('[data-testid="desktop-comparison-thumbnails"]');
    const headerRow = host.querySelector('[data-testid="desktop-comparison-headers"]');
    expect(thumbRow).not.toBeNull();
    expect(headerRow).not.toBeNull();
    expect(thumbRow?.querySelector('a')?.classList.contains('max-w-xs')).toBe(true);

    const singleCells = headerRow?.querySelectorAll('th') ?? [];
    expect(singleCells[0]?.textContent?.trim()).toBe('Detalhes');
    expect(singleCells[0]?.classList.contains('sticky')).toBe(true);
    expect(singleCells[0]?.classList.contains('top-0')).toBe(true);
    expect(singleCells[0]?.classList.contains('left-0')).toBe(true);
    expect(singleCells[0]?.classList.contains('z-30')).toBe(true);
    expect(singleCells[0]?.classList.contains('bg-canvas')).toBe(true);
    expect(singleCells[1]?.classList.contains('sticky')).toBe(true);
    expect(singleCells[1]?.classList.contains('top-0')).toBe(true);
    expect(singleCells[1]?.classList.contains('z-20')).toBe(true);
    expect(singleCells[1]?.classList.contains('bg-canvas')).toBe(true);
    expect(
      thumbRow?.querySelector('button[aria-label^="Remover "]')?.classList.contains('min-w-[44px]'),
    ).toBe(true);

    fixture.componentRef.setInput('launches', [primeView, brumadinho]);
    fixture.componentRef.setInput('stickyBgClass', 'bg-elevated');
    await fixture.whenStable();

    const pluralCells =
      host.querySelectorAll('[data-testid="desktop-comparison-headers"] th') ?? [];
    expect(pluralCells[0]?.textContent?.trim()).toBe('Comparativo');
    expect(pluralCells[0]?.classList.contains('bg-elevated')).toBe(true);
    expect(pluralCells[1]?.classList.contains('bg-elevated')).toBe(true);
    expect(thumbRow?.querySelector('a')?.classList.contains('max-w-xs')).toBe(false);
  });
});
