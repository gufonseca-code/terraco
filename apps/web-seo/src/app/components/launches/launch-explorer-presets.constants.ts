import {
  type LancamentoAmenitySlug,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  type LancamentoStageSlug,
} from '../../core/lancamentos.helpers';
import { type FilterDropdownOption } from '../shared/filter-dropdown.component';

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

export const STAGE_PRESETS: readonly {
  readonly value: 'todos' | LancamentoStageSlug;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { value: 'todos', label: 'Qualquer estágio', shortLabel: 'Todos' },
  { value: 'pre-lancamento', label: 'Pré-lançamento', shortLabel: 'Pré-lançamento' },
  { value: 'lancamento', label: 'Lançamento', shortLabel: 'Lançamento' },
  { value: 'em-construcao', label: 'Em construção', shortLabel: 'Em construção' },
  { value: 'pronto-para-morar', label: 'Pronto para morar', shortLabel: 'Pronto para morar' },
] as const;

export const OBJETIVO_PRESETS: readonly FilterDropdownOption[] = [
  { value: 'todos', label: 'Qualquer objetivo' },
  { value: 'Sair do aluguel', label: 'Sair do aluguel' },
  { value: 'Dar um upgrade', label: 'Dar um upgrade' },
  { value: 'Investir', label: 'Investir' },
] as const;

export const PRICE_MIN_PRESETS = [
  {
    value: '300000',
    numericValue: 300_000,
    label: 'A partir de R$ 300 mil',
    shortLabel: 'R$ 300 mil',
  },
  {
    value: '400000',
    numericValue: 400_000,
    label: 'A partir de R$ 400 mil',
    shortLabel: 'R$ 400 mil',
  },
  {
    value: '500000',
    numericValue: 500_000,
    label: 'A partir de R$ 500 mil',
    shortLabel: 'R$ 500 mil',
  },
  {
    value: '700000',
    numericValue: 700_000,
    label: 'A partir de R$ 700 mil',
    shortLabel: 'R$ 700 mil',
  },
] as const;

export const PRICE_MAX_PRESETS = [
  { value: '350000', numericValue: 350_000, label: 'Até R$ 350 mil', shortLabel: 'R$ 350 mil' },
  { value: '500000', numericValue: 500_000, label: 'Até R$ 500 mil', shortLabel: 'R$ 500 mil' },
  { value: '700000', numericValue: 700_000, label: 'Até R$ 700 mil', shortLabel: 'R$ 700 mil' },
  { value: '1000000', numericValue: 1_000_000, label: 'Até R$ 1 milhão', shortLabel: 'R$ 1 mi' },
] as const;

export const AREA_MIN_PRESETS = [
  { value: '30', numericValue: 30, label: '30 m² ou mais', shortLabel: '30 m²+' },
  { value: '45', numericValue: 45, label: '45 m² ou mais', shortLabel: '45 m²+' },
  { value: '50', numericValue: 50, label: '50 m² ou mais', shortLabel: '50 m²+' },
  { value: '70', numericValue: 70, label: '70 m² ou mais', shortLabel: '70 m²+' },
  { value: '100', numericValue: 100, label: '100 m² ou mais', shortLabel: '100 m²+' },
] as const;

export const SUITES_MIN_PRESETS = [
  { value: '1', numericValue: 1, label: '1+ suíte', shortLabel: '1+ suíte' },
  { value: '2', numericValue: 2, label: '2+ suítes', shortLabel: '2+ suítes' },
] as const;

export const BATHROOMS_MIN_PRESETS = [
  { value: '1', numericValue: 1, label: '1+ banheiro', shortLabel: '1+ banheiro' },
  { value: '2', numericValue: 2, label: '2+ banheiros', shortLabel: '2+ banheiros' },
  { value: '3', numericValue: 3, label: '3+ banheiros', shortLabel: '3+ banheiros' },
] as const;

export const AMENITY_PRESETS: readonly {
  readonly value: LancamentoAmenitySlug;
  readonly label: string;
}[] = [
  { value: 'piscina', label: 'Piscina' },
  { value: 'academia', label: 'Academia' },
  { value: 'coworking', label: 'Coworking' },
  { value: 'pet-place', label: 'Pet place' },
  { value: 'espaco-gourmet', label: 'Espaço gourmet' },
  { value: 'portaria-24h', label: 'Portaria 24h' },
] as const;

export const PARKING_PRESETS: readonly {
  readonly value: LancamentoParkingFilter;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { value: 'todas', label: 'Qualquer vaga', shortLabel: 'Todas' },
  { value: 'com-vaga', label: 'Vaga inclusa', shortLabel: 'Vaga inclusa' },
  {
    value: 'com-vaga-ou-opcional',
    label: 'Vaga inclusa ou opcional',
    shortLabel: 'Inclusa ou opcional',
  },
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

export const STAGE_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = STAGE_PRESETS.map(
  (preset) => ({ value: preset.value, label: preset.label }),
);

export const PRICE_MIN_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todos', label: 'Qualquer mínimo' },
  ...PRICE_MIN_PRESETS.map((preset) => ({ value: preset.value, label: preset.shortLabel })),
];

export const PRICE_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todos', label: 'Qualquer preço' },
  ...PRICE_MAX_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const PRICE_MAX_RANGE_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todos', label: 'Qualquer máximo' },
  ...PRICE_MAX_PRESETS.map((preset) => ({ value: preset.value, label: preset.shortLabel })),
];

export const AREA_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todas', label: 'Qualquer metragem' },
  ...AREA_MIN_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const SUITES_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todas', label: 'Qualquer' },
  ...SUITES_MIN_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const BATHROOMS_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todos', label: 'Qualquer' },
  ...BATHROOMS_MIN_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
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

export const VALID_STAGE_VALUES = new Set<string>(
  STAGE_PRESETS.filter((preset) => preset.value !== 'todos').map((preset) => preset.value),
);
export const VALID_PRICE_MIN = new Set<number>(
  PRICE_MIN_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_PRICE_MAX = new Set<number>(
  PRICE_MAX_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_AREA_MIN = new Set<number>(
  AREA_MIN_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_SUITES_MIN = new Set<number>(
  SUITES_MIN_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_BATHROOMS_MIN = new Set<number>(
  BATHROOMS_MIN_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_AMENITY_VALUES = new Set<string>(AMENITY_PRESETS.map((preset) => preset.value));
export const VALID_DELIVERY_YEARS = new Set<number>(
  DELIVERY_YEAR_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_PARKING_VALUES = new Set<string>(PARKING_PRESETS.map((preset) => preset.value));
export const VALID_SORT_VALUES = new Set<string>(SORT_OPTIONS.map((option) => option.value));

export const EXPLORER_DROPDOWN_OPTIONS = {
  tipologia: TIPOLOGIA_DROPDOWN_OPTIONS,
  stage: STAGE_DROPDOWN_OPTIONS,
  objetivo: OBJETIVO_PRESETS,
  minPrice: PRICE_MIN_DROPDOWN_OPTIONS,
  maxPrice: PRICE_MAX_RANGE_OPTIONS,
  price: PRICE_DROPDOWN_OPTIONS,
  area: AREA_DROPDOWN_OPTIONS,
  suites: SUITES_DROPDOWN_OPTIONS,
  bathrooms: BATHROOMS_DROPDOWN_OPTIONS,
  amenities: AMENITY_PRESETS,
  parking: PARKING_DROPDOWN_OPTIONS,
  delivery: DELIVERY_DROPDOWN_OPTIONS,
  sort: SORT_DROPDOWN_OPTIONS,
} as const;
