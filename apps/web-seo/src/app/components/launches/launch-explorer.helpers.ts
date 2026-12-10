import { type ParamMap } from '@angular/router';

export interface ParsedExplorerQueryParams {
  readonly q: string;
  readonly bairro: string;
  readonly tipologia: string;
  readonly objetivo: string | null;
}

export interface ExplorerQueryParamUpdates {
  readonly q?: string;
  readonly bairro?: string;
  readonly tipologia?: string;
  readonly objetivo?: string;
}

export function parseExplorerQueryParams(map: ParamMap): ParsedExplorerQueryParams {
  const q = (map.get('q') ?? '').trim();
  const bairro = (map.get('bairro') ?? '').trim();
  const tipologia = (map.get('tipologia') ?? '').trim() || 'Todas';
  const objetivo = (map.get('objetivo') ?? '').trim() || null;
  return { q, bairro, tipologia, objetivo };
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
  return queryParams;
}
