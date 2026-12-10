import { type ParamMap } from '@angular/router';
import { type FilterDropdownOption } from '../shared/filter-dropdown.component';
import { type JourneyDestination } from '../shared/next-journey.component';

export const TIPOLOGIA_FILTERS = [
  'Todas',
  'Studio',
  '1 quarto',
  '2 quartos',
  'Garden',
  'Cobertura',
] as const;

export const TIPOLOGIA_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = TIPOLOGIA_FILTERS.map(
  (tipologia) => ({
    value: tipologia,
    label: tipologia === 'Todas' ? 'Todas as tipologias' : tipologia,
  }),
);

export const CATALOG_NEXT_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Explorar por objetivo ou bairro',
    description:
      'Escolha seu objetivo em um clique para ordenar o catálogo ou abra os guias de bairros em BH.',
    actionLabel: 'Escolher por objetivo',
    route: '/',
    fragment: 'descoberta-guiada',
  },
  {
    title: 'Guias de bairros em BH',
    description:
      'Compare mobilidade, serviços de rotina e perfil dos lançamentos em Estoril, Prado, Santa Efigênia, Serrano e Buritis.',
    actionLabel: 'Explorar bairros',
    route: '/bairros',
  },
  {
    title: 'Guia do bairro Estoril',
    description:
      'Mobilidade pela Av. Barão Homem de Melo, proximidade ao Buritis e lançamentos na região.',
    actionLabel: 'Explorar Estoril',
    route: ['/bairros', 'estoril'],
  },
];

export type ExplorerViewMode = 'lista' | 'mapa';

export interface ParsedExplorerQueryParams {
  readonly q: string;
  readonly bairro: string;
  readonly tipologia: string;
  readonly objetivo: string | null;
  readonly visao: ExplorerViewMode;
}

export interface ExplorerQueryParamUpdates {
  readonly q?: string;
  readonly bairro?: string;
  readonly tipologia?: string;
  readonly objetivo?: string;
  readonly visao?: ExplorerViewMode | '';
}

export function parseExplorerQueryParams(map: ParamMap): ParsedExplorerQueryParams {
  const q = (map.get('q') ?? '').trim();
  const bairro = (map.get('bairro') ?? '').trim();
  const tipologia = (map.get('tipologia') ?? '').trim() || 'Todas';
  const objetivo = (map.get('objetivo') ?? '').trim() || null;
  const rawVisao = (map.get('visao') ?? '').trim().toLowerCase();
  const visao: ExplorerViewMode = rawVisao === 'mapa' ? 'mapa' : 'lista';
  return { q, bairro, tipologia, objetivo, visao };
}

export function buildExplorerQueryParamsPatch(
  updates: ExplorerQueryParamUpdates,
): Record<string, string | null> {
  const queryParams: Record<string, string | null> = {};
  if ('q' in updates) {
    queryParams['q'] = updates.q || null;
  }
  if ('bairro' in updates) {
    queryParams['bairro'] = updates.bairro || null;
  }
  if ('tipologia' in updates) {
    queryParams['tipologia'] = updates.tipologia || null;
  }
  if ('objetivo' in updates) {
    queryParams['objetivo'] = updates.objetivo || null;
  }
  if ('visao' in updates) {
    queryParams['visao'] = updates.visao === 'mapa' ? 'mapa' : null;
  }
  return queryParams;
}
