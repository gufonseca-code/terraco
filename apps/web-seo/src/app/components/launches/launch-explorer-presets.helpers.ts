import {
  type LancamentoParkingFilter,
  type LancamentoSortBy,
} from '../../core/lancamentos.helpers';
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

export const PRICE_MAX_PRESETS = [
  { value: '350000', numericValue: 350_000, label: 'Até R$ 350 mil' },
  { value: '500000', numericValue: 500_000, label: 'Até R$ 500 mil' },
  { value: '700000', numericValue: 700_000, label: 'Até R$ 700 mil' },
  { value: '1000000', numericValue: 1_000_000, label: 'Até R$ 1 milhão' },
] as const;

export const AREA_MIN_PRESETS = [
  { value: '30', numericValue: 30, label: '30 m² ou mais', shortLabel: '30 m²+' },
  { value: '45', numericValue: 45, label: '45 m² ou mais', shortLabel: '45 m²+' },
  { value: '50', numericValue: 50, label: '50 m² ou mais', shortLabel: '50 m²+' },
  { value: '70', numericValue: 70, label: '70 m² ou mais', shortLabel: '70 m²+' },
  { value: '100', numericValue: 100, label: '100 m² ou mais', shortLabel: '100 m²+' },
] as const;

export const PARKING_PRESETS: readonly {
  readonly value: LancamentoParkingFilter;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { value: 'todas', label: 'Qualquer vaga', shortLabel: 'Todas' },
  { value: 'com-vaga', label: 'Com vaga', shortLabel: 'Com vaga' },
  { value: '2-ou-mais', label: '2 ou mais vagas', shortLabel: '2+ vagas' },
] as const;

export const DELIVERY_YEAR_PRESETS = [
  { value: '2028', numericValue: 2028, label: 'Até 2028' },
  { value: '2029', numericValue: 2029, label: 'Até 2029' },
  { value: '2030', numericValue: 2030, label: 'Até 2030' },
] as const;

export const SORT_OPTIONS: readonly {
  readonly value: LancamentoSortBy;
  readonly label: string;
}[] = [
  { value: 'relevancia', label: 'Relevância' },
  { value: 'menor-preco', label: 'Menor preço' },
  { value: 'maior-preco', label: 'Maior preço' },
  { value: 'maior-metragem', label: 'Maior metragem' },
  { value: 'entrega-proxima', label: 'Entrega mais próxima' },
] as const;

export const PRICE_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todos', label: 'Qualquer preço' },
  ...PRICE_MAX_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const AREA_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todas', label: 'Qualquer metragem' },
  ...AREA_MIN_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const PARKING_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = PARKING_PRESETS.map(
  (preset) => ({ value: preset.value, label: preset.label }),
);

export const DELIVERY_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todas', label: 'Qualquer entrega' },
  ...DELIVERY_YEAR_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const SORT_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = SORT_OPTIONS.map(
  (option) => ({
    value: option.value,
    label: option.label,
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

export const VALID_PRICE_MAX = new Set<number>(
  PRICE_MAX_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_AREA_MIN = new Set<number>(
  AREA_MIN_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_DELIVERY_YEARS = new Set<number>(
  DELIVERY_YEAR_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_PARKING_VALUES = new Set<string>(PARKING_PRESETS.map((preset) => preset.value));
export const VALID_SORT_VALUES = new Set<string>(SORT_OPTIONS.map((option) => option.value));

export function getPricePresetLabel(maxPrice: number | null): string | null {
  return PRICE_MAX_PRESETS.find((preset) => preset.numericValue === maxPrice)?.label ?? null;
}

export function getAreaPreset(minArea: number | null) {
  return AREA_MIN_PRESETS.find((preset) => preset.numericValue === minArea) ?? null;
}

export function getParkingPreset(parking: LancamentoParkingFilter) {
  return parking === 'todas'
    ? null
    : (PARKING_PRESETS.find((preset) => preset.value === parking) ?? null);
}

export function getDeliveryPresetLabel(deliveryYear: number | null): string | null {
  return (
    DELIVERY_YEAR_PRESETS.find((preset) => preset.numericValue === deliveryYear)?.label ?? null
  );
}

export function getSortOptionLabel(sortBy: LancamentoSortBy): string {
  return SORT_OPTIONS.find((option) => option.value === sortBy)?.label ?? 'Relevância';
}
