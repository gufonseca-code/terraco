import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { formatCurrencyBRL, type Lancamento } from '../../core';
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
      expect(brumadinho.precoMetroQuadrado).toBeTruthy();
      expect(formatComparisonPricePerSqm(brumadinho)).toBe(brumadinho.precoMetroQuadrado);
    });

    it('computes approximate R$/m² from precoAPartirDe and minArea when precoMetroQuadrado is absent', () => {
      const expected = `Aprox. ${formatCurrencyBRL(484676 / 49.38)}/m²`;
      expect(formatComparisonPricePerSqm(primeView)).toBe(expected);
      expect(normalizeSpaces(formatComparisonPricePerSqm(primeView))).toBe('Aprox. R$ 9.815/m²');
    });

    it('falls back to Sob consulta when price or valid area is missing instead of NaN or Infinity', () => {
      const noPrice: Lancamento = {
        ...primeView,
        precoMetroQuadrado: undefined,
        precoAPartirDe: undefined,
      };
      const zeroPrice: Lancamento = {
        ...primeView,
        precoMetroQuadrado: undefined,
        precoAPartirDe: 0,
      };
      const invalidArea: Lancamento = {
        ...primeView,
        precoMetroQuadrado: undefined,
        metragem: 'Sob consulta',
      };
      const zeroArea: Lancamento = {
        ...primeView,
        precoMetroQuadrado: undefined,
        metragem: '0 m²',
      };

      expect(formatComparisonPricePerSqm(noPrice)).toBe('Sob consulta');
      expect(formatComparisonPricePerSqm(zeroPrice)).toBe('Sob consulta');
      expect(formatComparisonPricePerSqm(invalidArea)).toBe('Sob consulta');
      expect(formatComparisonPricePerSqm(zeroArea)).toBe('Sob consulta');
    });
  });

  describe('getLaunchMinimumDownPayment', () => {
    it('returns entradaMinima for hydrated launches and undefined for missing or non-positive values', () => {
      expect(getLaunchMinimumDownPayment(primeView)).toBe(primeView.entradaMinima);
      expect(
        getLaunchMinimumDownPayment({
          ...primeView,
          entradaMinima: undefined,
        }),
      ).toBeUndefined();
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
    expect(pricePerSqmRow?.textContent).toContain(brumadinho.precoMetroQuadrado!);

    expect(downPaymentRow?.textContent).toContain('Entrada mínima');
    expect(normalizeSpaces(downPaymentRow?.textContent ?? '')).toContain('R$ 38.774');
    expect(normalizeSpaces(downPaymentRow?.textContent ?? '')).toContain('R$ 89.400');
  });

  it('shows skeleton loaders for Entrada mínima and Preço por m² while hydrating unhydrated launches and falls back safely once cleared', async () => {
    const unhydratedLaunch: Lancamento = {
      ...primeView,
      precoAPartirDe: undefined,
      precoMetroQuadrado: undefined,
      entradaMinima: undefined,
    };

    const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
    fixture.componentRef.setInput('launches', [unhydratedLaunch]);
    fixture.componentRef.setInput('hydratingSlugs', new Set([unhydratedLaunch.slug]));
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

  it('renders split sticky thead rows with singular Detalhes vs plural Comparativo copy and stickyBgClass', async () => {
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
      headerRow
        ?.querySelector('button[aria-label^="Remover "]')
        ?.classList.contains('min-w-[44px]'),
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

  describe('mobile-pair layout', () => {
    it('renders all 12 comparison rows and combines pair pagination with the Somente diferenças toggle', async () => {
      const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
      fixture.componentRef.setInput('layout', 'mobile-pair');
      fixture.componentRef.setInput('launches', [primeView, brumadinho, horizon]);
      await fixture.whenStable();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('table')).toBeNull();
      expect(host.querySelector('[data-testid="mobile-comparison-matrix"]')).not.toBeNull();

      const toolbar = host.querySelector('[data-testid="comparison-diff-toolbar"]');
      const pagination = toolbar?.querySelector('[data-testid="mobile-comparison-pagination"]');
      const toggle = toolbar?.querySelector(
        '[data-testid="comparison-diff-toggle"]',
      ) as HTMLButtonElement | null;
      expect(toolbar).not.toBeNull();
      expect(pagination).not.toBeNull();
      expect(pagination?.textContent).toContain('1–2 de 3');
      expect(toggle).not.toBeNull();
      expect(toggle?.classList.contains('min-h-[44px]')).toBe(true);

      const prevBtn = pagination?.querySelector<HTMLButtonElement>(
        'button[aria-label="Ver par anterior de lançamentos"]',
      );
      const nextBtn = pagination?.querySelector<HTMLButtonElement>(
        'button[aria-label="Ver próximo par de lançamentos"]',
      );
      expect(prevBtn?.classList.contains('min-h-[44px]')).toBe(true);
      expect(prevBtn?.classList.contains('min-w-[44px]')).toBe(true);
      expect(nextBtn?.classList.contains('min-h-[44px]')).toBe(true);
      expect(nextBtn?.classList.contains('min-w-[44px]')).toBe(true);

      // Verify all key decision rows are present in mobile mode
      const stageRow = host.querySelector('[data-testid="comparison-row-estagio"]');
      const pricePerSqmRow = host.querySelector('[data-testid="comparison-row-preco-m2"]');
      const downPaymentRow = host.querySelector('[data-testid="comparison-row-entrada"]');

      expect(stageRow?.textContent).toContain('Estágio');
      expect(stageRow?.textContent).toContain(primeView.badge);
      expect(stageRow?.textContent).toContain(brumadinho.badge);

      expect(pricePerSqmRow?.textContent).toContain('Preço por m²');
      expect(normalizeSpaces(pricePerSqmRow?.textContent ?? '')).toContain('Aprox. R$ 9.815/m²');
      expect(pricePerSqmRow?.textContent).toContain(brumadinho.precoMetroQuadrado!);

      expect(downPaymentRow?.textContent).toContain('Entrada mínima');
      expect(normalizeSpaces(downPaymentRow?.textContent ?? '')).toContain('R$ 38.774');
      expect(normalizeSpaces(downPaymentRow?.textContent ?? '')).toContain('R$ 89.400');

      const rowTestIds = [
        'comparison-row-estagio',
        'comparison-row-quartos',
        'comparison-row-metragem',
        'comparison-row-tipologias',
        'comparison-row-vagas',
        'comparison-row-entrega',
        'comparison-row-preco',
        'comparison-row-preco-m2',
        'comparison-row-entrada',
        'comparison-row-construtora',
        'comparison-row-diferenciais',
      ];
      for (const id of rowTestIds) {
        expect(host.querySelector(`[data-testid="${id}"]`)).not.toBeNull();
      }
    });

    it('recomputes rowDifferences per visible mobile pair and emits polite status announcements', async () => {
      const cloneOfBrumadinho: Lancamento = {
        ...brumadinho,
        slug: 'brumadinho-copy',
        nome: 'Brumadinho Copy',
      };

      const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
      const announcements: string[] = [];
      fixture.componentInstance.statusAnnouncement.subscribe((msg) => announcements.push(msg));

      fixture.componentRef.setInput('layout', 'mobile-pair');
      fixture.componentRef.setInput('launches', [primeView, brumadinho, cloneOfBrumadinho]);
      await fixture.whenStable();

      const host = fixture.nativeElement as HTMLElement;
      const toggle = host.querySelector(
        '[data-testid="comparison-diff-toggle"]',
      ) as HTMLButtonElement;
      const nextBtn = host.querySelector(
        'button[aria-label="Ver próximo par de lançamentos"]',
      ) as HTMLButtonElement;

      // Pair 1–2 (Prime View vs Brumadinho 165) has differences
      toggle.click();
      await fixture.whenStable();

      expect(toggle.getAttribute('aria-pressed')).toBe('true');
      expect(toggle.classList.contains('terraco-btn-moss')).toBe(true);
      expect(host.querySelector('[data-testid="comparison-no-differences"]')).toBeNull();
      const priceRow = host.querySelector('[data-testid="comparison-row-preco"]');
      expect(priceRow?.getAttribute('data-row-diff')).toBe('true');
      expect(announcements[announcements.length - 1]).toBe(
        'Exibindo somente atributos diferentes entre os lançamentos.',
      );

      // Page to Pair 2–3 (Brumadinho 165 vs Brumadinho Copy) -> all attributes identical
      nextBtn.click();
      await fixture.whenStable();

      expect(host.querySelector('[data-testid="comparison-row-preco"]')).toBeNull();
      expect(host.querySelector('[data-testid="comparison-row-estagio"]')).toBeNull();
      const noDiffNotice = host.querySelector('[data-testid="comparison-no-differences"]');
      expect(noDiffNotice?.textContent).toContain(
        'Todos os atributos comparados são iguais entre os lançamentos selecionados.',
      );
      expect(announcements[announcements.length - 1]).toBe(
        'Comparando 2–3 de 3: Brumadinho 165, Brumadinho Copy.',
      );

      // Disable differences filter -> all rows reappear
      toggle.click();
      await fixture.whenStable();

      expect(host.querySelector('[data-testid="comparison-no-differences"]')).toBeNull();
      expect(host.querySelector('[data-testid="comparison-row-estagio"]')).not.toBeNull();
      expect(announcements[announcements.length - 1]).toBe(
        'Exibindo todos os atributos dos lançamentos.',
      );
    });

    it('renders hydration skeletons for Preço por m² and Entrada mínima in mobile-pair mode and falls back to Sob consulta', async () => {
      const unhydratedLaunch: Lancamento = {
        ...primeView,
        precoAPartirDe: undefined,
        precoMetroQuadrado: undefined,
        entradaMinima: undefined,
      };

      const fixture = TestBed.createComponent(LaunchComparisonTableComponent);
      fixture.componentRef.setInput('layout', 'mobile-pair');
      fixture.componentRef.setInput('launches', [unhydratedLaunch, brumadinho]);
      fixture.componentRef.setInput('hydratingSlugs', new Set([unhydratedLaunch.slug]));
      await fixture.whenStable();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="comparison-skeleton-preco-m2"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="comparison-skeleton-entrada"]')).not.toBeNull();

      fixture.componentRef.setInput('hydratingSlugs', new Set<string>());
      await fixture.whenStable();

      expect(host.querySelector('[data-testid="comparison-skeleton-preco-m2"]')).toBeNull();
      expect(host.querySelector('[data-testid="comparison-skeleton-entrada"]')).toBeNull();
      expect(host.querySelector('[data-testid="comparison-row-preco-m2"]')?.textContent).toContain(
        'Sob consulta',
      );
      expect(host.querySelector('[data-testid="comparison-row-entrada"]')?.textContent).toContain(
        'Sob consulta',
      );
    });
  });
});
