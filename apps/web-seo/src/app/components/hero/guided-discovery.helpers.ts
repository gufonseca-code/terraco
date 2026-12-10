import { normalizeSearchText } from '../../core/format.utils';
import {
  type LancamentoSummary,
  formatCurrencyBRL,
  rankLancamentosByObjetivo,
} from '../../core/lancamentos.helpers';

export type ObjetivoOption = 'Sair do aluguel' | 'Dar um upgrade' | 'Investir';
export type TipologiaOption = 'Studio ou 1 quarto' | '2 quartos com suíte' | 'Garden ou cobertura';
export type RegiaoOption =
  'Estoril / Buritis' | 'Santa Efigênia' | 'Serrano / Castelo' | 'Qualquer região';

export interface GuidedMatchPreview {
  readonly item: LancamentoSummary;
  readonly reason: string;
  readonly priceLabel: string | null;
}

export interface GuidedSelection {
  readonly objetivo: ObjetivoOption | null;
  readonly tipologia: TipologiaOption | null;
  readonly regiao: RegiaoOption | null;
}

export const MAX_INLINE_MATCHES = 3;

export const OBJETIVO_OPTIONS: readonly ObjetivoOption[] = [
  'Sair do aluguel',
  'Dar um upgrade',
  'Investir',
];

export const TIPOLOGIA_OPTIONS: readonly TipologiaOption[] = [
  'Studio ou 1 quarto',
  '2 quartos com suíte',
  'Garden ou cobertura',
];

export const REGIAO_OPTIONS: readonly RegiaoOption[] = [
  'Estoril / Buritis',
  'Santa Efigênia',
  'Serrano / Castelo',
  'Qualquer região',
];

export const TIPOLOGIA_MATCHERS: Record<
  TipologiaOption,
  { readonly keywords: readonly string[]; readonly query: string }
> = {
  'Studio ou 1 quarto': {
    keywords: ['studio', '1 quarto'],
    query: 'Studio',
  },
  '2 quartos com suíte': {
    keywords: ['2 quartos', '2 suites'],
    query: '2 quartos',
  },
  'Garden ou cobertura': {
    keywords: ['garden', 'cobertura'],
    query: 'Garden',
  },
};

export const REGIAO_MATCHERS: Record<
  RegiaoOption,
  { readonly keywords: readonly string[]; readonly query: string | null }
> = {
  'Estoril / Buritis': {
    keywords: ['estoril', 'buritis'],
    query: 'Estoril',
  },
  'Santa Efigênia': {
    keywords: ['santa efigenia'],
    query: 'Santa Efigênia',
  },
  'Serrano / Castelo': {
    keywords: ['serrano', 'castelo'],
    query: 'Serrano',
  },
  'Qualquer região': {
    keywords: [],
    query: null,
  },
};

interface NormalizedGuidedIndex {
  readonly regiaoText: string;
  readonly tipologiaText: string;
}

const normalizedGuidedCache = new WeakMap<LancamentoSummary, NormalizedGuidedIndex>();

function getNormalizedGuidedIndex(item: LancamentoSummary): NormalizedGuidedIndex {
  let cached = normalizedGuidedCache.get(item);
  if (!cached) {
    cached = {
      regiaoText: normalizeSearchText(`${item.bairro} ${item.resumo}`),
      tipologiaText: normalizeSearchText(`${item.quartos} ${item.tipologias} ${item.resumo}`),
    };
    normalizedGuidedCache.set(item, cached);
  }
  return cached;
}

export function filterAndRankGuidedLaunches(
  items: readonly LancamentoSummary[],
  selection: GuidedSelection,
): readonly LancamentoSummary[] {
  const { objetivo, tipologia, regiao } = selection;
  const regiaoKeywords =
    regiao && regiao !== 'Qualquer região' ? REGIAO_MATCHERS[regiao].keywords : null;
  const tipologiaKeywords = tipologia ? TIPOLOGIA_MATCHERS[tipologia].keywords : null;

  if (!regiaoKeywords && !tipologiaKeywords) {
    return rankLancamentosByObjetivo(items, objetivo);
  }

  const filtered = items.filter((item) => {
    const index = getNormalizedGuidedIndex(item);

    if (regiaoKeywords) {
      const matchesRegiao = regiaoKeywords.some((keyword) => index.regiaoText.includes(keyword));
      if (!matchesRegiao) {
        return false;
      }
    }

    if (tipologiaKeywords) {
      const matchesTipologia = tipologiaKeywords.some((keyword) =>
        index.tipologiaText.includes(keyword),
      );
      if (!matchesTipologia) {
        return false;
      }
    }

    return true;
  });

  return rankLancamentosByObjetivo(filtered, objetivo);
}

export function buildGuidedMatchReason(
  item: LancamentoSummary,
  selectedObjetivo: ObjetivoOption | null,
): string {
  const specs = `${item.quartos} · ${item.metragem}`;
  const entrega = item.entrega?.trim() ? ` · entrega ${item.entrega.trim()}` : '';

  if (selectedObjetivo === 'Sair do aluguel') {
    return `Combina para sair do aluguel: ${specs} com fluxo facilitado na planta${entrega}.`;
  }
  if (selectedObjetivo === 'Dar um upgrade') {
    return `Mais espaço e conforto no ${item.bairro}: ${specs}${entrega}.`;
  }
  if (selectedObjetivo === 'Investir') {
    return `Perfil de alta liquidez no ${item.bairro}: ${specs}${entrega}.`;
  }
  return `${specs} no ${item.bairro}${entrega}.`;
}

export function buildGuidedMatchPreviews(
  matches: readonly LancamentoSummary[],
  selectedObjetivo: ObjetivoOption | null,
  maxItems: number = MAX_INLINE_MATCHES,
): readonly GuidedMatchPreview[] {
  return matches.slice(0, maxItems).map((item) => ({
    item,
    reason: buildGuidedMatchReason(item, selectedObjetivo),
    priceLabel:
      typeof item.precoAPartirDe === 'number' && item.precoAPartirDe > 0
        ? `A partir de ${formatCurrencyBRL(item.precoAPartirDe)}`
        : null,
  }));
}

export function buildGuidedSummary(matches: readonly LancamentoSummary[]): string {
  const names = matches.map((item) => item.nome).join(', ');
  if (matches.length === 1) {
    return `1 lançamento combina com sua seleção: ${names}.`;
  }
  return `${matches.length} lançamentos combinam com sua seleção: ${names}.`;
}

export function buildGuidedCtaLabel(hasSelection: boolean, matchCount: number): string {
  if (!hasSelection || matchCount === 0) {
    return 'Explorar lançamentos';
  }
  if (matchCount === 1) {
    return 'Ver 1 lançamento recomendado';
  }
  return `Ver ${matchCount} lançamentos recomendados`;
}

export function buildGuidedQueryParams(
  hasSelection: boolean,
  matchCount: number,
  selection: GuidedSelection,
): Record<string, string> {
  if (!hasSelection || matchCount === 0) {
    return {};
  }

  const params: Record<string, string> = {};
  if (selection.regiao) {
    const regiaoQuery = REGIAO_MATCHERS[selection.regiao].query;
    if (regiaoQuery) {
      params['q'] = regiaoQuery;
    }
  }
  if (selection.tipologia) {
    params['tipologia'] = TIPOLOGIA_MATCHERS[selection.tipologia].query;
  }
  if (selection.objetivo) {
    params['objetivo'] = selection.objetivo;
  }

  return params;
}
