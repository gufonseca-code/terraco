import { Injectable, signal } from '@angular/core';
import { normalizeSearchText } from '../../core';

export type SimulatorGlossaryTermId =
  | 'incc'
  | 'ipca'
  | 'itbi'
  | 'condominio'
  | 'iptu'
  | 'sac'
  | 'price'
  | 'juros-remuneratorios'
  | 'opex'
  | 'capex'
  | 'pre-ir'
  | 'stj-2026';

export interface SimulatorGlossaryEntry {
  readonly id: SimulatorGlossaryTermId;
  readonly label: string;
  readonly definition: string;
  readonly matchers: readonly string[];
}

export const SIMULATOR_GLOSSARY: Record<SimulatorGlossaryTermId, SimulatorGlossaryEntry> = {
  incc: {
    id: 'incc',
    label: 'INCC',
    definition:
      'INCC: índice da construção civil que reajusta mensalmente o saldo das parcelas durante o período de obras.',
    matchers: ['incc'],
  },
  ipca: {
    id: 'ipca',
    label: 'IPCA',
    definition:
      'IPCA: índice oficial de inflação do país, usado em contratos corrigidos após a entrega das chaves ou em linhas específicas de financiamento.',
    matchers: ['ipca'],
  },
  itbi: {
    id: 'itbi',
    label: 'ITBI',
    definition:
      'ITBI: imposto municipal pago na transferência do imóvel para o nome do comprador, calculado sobre o valor da compra.',
    matchers: ['itbi'],
  },
  condominio: {
    id: 'condominio',
    label: 'Condomínio',
    definition:
      'Condomínio: taxa mensal rateada entre os moradores para manutenção das áreas comuns, portaria e serviços do edifício. Em lançamentos na planta, o valor é estimado até a aprovação da convenção.',
    matchers: ['condominio', 'taxa condominial'],
  },
  iptu: {
    id: 'iptu',
    label: 'IPTU',
    definition:
      'IPTU (Imposto Predial e Territorial Urbano): tributo municipal anual cobrado pela Prefeitura de Belo Horizonte, exibido aqui em referência mensal (12x) estimada até o lançamento individual da unidade.',
    matchers: ['iptu'],
  },
  sac: {
    id: 'sac',
    label: 'SAC',
    definition:
      'SAC (Sistema de Amortização Constante): a amortização da dívida é fixa todo mês e os juros caem sobre o saldo devedor, fazendo as parcelas começarem maiores e diminuírem ao longo do prazo.',
    matchers: ['sac', 'tabela sac'],
  },
  price: {
    id: 'price',
    label: 'Price',
    definition:
      'Tabela Price: as parcelas são fixas ao longo de todo o financiamento (sem considerar correção monetária), começando menores que na SAC, mas com mais juros pagos no total.',
    matchers: ['price', 'tabela price'],
  },
  'juros-remuneratorios': {
    id: 'juros-remuneratorios',
    label: 'Juros remuneratórios',
    definition:
      'Juros remuneratórios: juros cobrados sobre o capital emprestado ao longo do tempo, além da correção monetária. No fluxo direto durante a obra, não há incidência.',
    matchers: ['juros remuneratorios'],
  },
  opex: {
    id: 'opex',
    label: 'OpEx',
    definition:
      'OpEx (despesas operacionais): custos recorrentes da locação por temporada, como taxas de plataforma, gestão, limpeza, condomínio e contas de consumo.',
    matchers: ['opex', 'despesas operacionais'],
  },
  capex: {
    id: 'capex',
    label: 'CapEx',
    definition:
      'CapEx: investimentos iniciais ou pontuais para preparar o imóvel, como mobília, enxoval, eletrodomésticos, decoração e eventuais reformas.',
    matchers: ['capex'],
  },
  'pre-ir': {
    id: 'pre-ir',
    label: 'Pré-IR',
    definition:
      'Pré-IR: estimativa antes do desconto do Imposto de Renda sobre os rendimentos de aluguel, que varia conforme o regime tributário do proprietário.',
    matchers: ['pre-ir'],
  },
  'stj-2026': {
    id: 'stj-2026',
    label: 'STJ 2026',
    definition:
      'STJ 2026: entendimento do Superior Tribunal de Justiça segundo o qual condomínios residenciais podem restringir locações de curta temporada quando a convenção proíbe.',
    matchers: ['stj 2026'],
  },
};

const GLOSSARY_SCAN_ORDER: readonly SimulatorGlossaryTermId[] = [
  'juros-remuneratorios',
  'incc',
  'ipca',
  'itbi',
  'condominio',
  'iptu',
  'sac',
  'price',
  'pre-ir',
  'opex',
  'capex',
  'stj-2026',
];

/**
 * Returns glossary term IDs mentioned in a compliance note or disclaimer text,
 * preserving a deterministic, reader-friendly order.
 */
export function extractGlossaryTermsFromText(text: string | undefined): SimulatorGlossaryTermId[] {
  if (!text) return [];
  const normalized = normalizeSearchText(text);
  return GLOSSARY_SCAN_ORDER.filter((id) =>
    SIMULATOR_GLOSSARY[id].matchers.some((matcher) => normalized.includes(matcher)),
  );
}

/**
 * Coordinates open inline glossary popovers so opening one term automatically
 * closes any other active glossary popover on the page.
 */
@Injectable({ providedIn: 'root' })
export class SimulatorGlossaryStateService {
  readonly activePopoverId = signal<string | null>(null);

  open(id: string): void {
    this.activePopoverId.set(id);
  }

  close(id?: string): void {
    if (id === undefined || this.activePopoverId() === id) {
      this.activePopoverId.set(null);
    }
  }

  toggle(id: string): void {
    this.activePopoverId.update((current) => (current === id ? null : id));
  }
}
