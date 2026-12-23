import {
  SINGLE_TIPOLOGIA_OPTIONS,
  type SingleTipologiaOption,
  deriveTipologiasFromText,
  matchesTipologiaFilter,
  resolveKnownTipologia,
} from './filter-taxonomy';
import { normalizeSearchText } from './format.utils';
import type { UtmParams } from './utm.service';

export interface LaunchMediaItem {
  url: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface LaunchDocItem {
  titulo: string;
  url: string;
}

export interface LaunchEntornoItem {
  local: string;
  tempo: string;
  modo?: 'a-pe' | 'carro';
}

export interface LaunchPilarSubgroup {
  titulo: string;
  itens: string[];
}

export interface LaunchPilarGroup {
  id: 'lazer' | 'praticidade' | 'seguranca' | 'acabamentos' | 'uso';
  label: string;
  itens: string[];
  subgrupos?: LaunchPilarSubgroup[];
}

export interface LaunchDirectFlowConfig {
  readonly modelo: string;
  readonly valorPadrao: number;
  readonly valorMinimo: number;
  readonly valorMaximo: number;
  readonly passo: number;
  readonly sinalPercentual: number;
  readonly sinalParcelas: number;
  readonly prazosMeses: readonly number[];
  readonly planoHibridoMensalPercentual: number;
  readonly planoHibridoAnualPercentual: number;
  readonly planoHibridoAnuaisMeses: readonly number[];
  readonly planoHibridoChavesPercentual: number;
  readonly inccSimuladoAnual: number;
  readonly observacao: string;
  readonly whatsappFechamento?: string;
  readonly tabelaReferencia?: string;
  readonly tabelaValidaAte?: string;
}

export interface LaunchRentalOption {
  readonly configuracao: string;
  readonly mensalBruto: number;
  readonly anualBruto: number;
  readonly detalhe?: string;
}

export interface LaunchShortStayConfig {
  readonly fonteMercado: string;
  readonly anunciosAtivosBh: number;
  readonly crescimentoOfertaAnualPct: number;
  readonly diariaMediaBh: number;
  readonly ocupacaoBaseBhPct: number;
  readonly valorReferenciaPadrao: number;
  readonly valoresReferenciaOpcoes: readonly number[];
  readonly diariasOpcoes: readonly number[];
  readonly ocupacoesOpcoesPct: readonly number[];
  readonly ocupacaoPadraoPct: number;
  readonly opexPadraoPct: number;
  readonly diasPorMes: number;
}

export interface LaunchRentalStudy {
  readonly longaDuracao: readonly LaunchRentalOption[];
  readonly curtaDuracao?: LaunchShortStayConfig;
  readonly avisoConformidade: string;
}

export interface LaunchMarketBenchmarkItem {
  readonly nome: string;
  readonly bairro: string;
  readonly areaReferencia: string;
  readonly precoMetroQuadrado: string;
  readonly detalhe?: string;
  readonly destaque?: boolean;
}

export interface LaunchNeighborhoodStat {
  readonly valor: string;
  readonly rotulo: string;
}

export interface LaunchDemandProfiles {
  readonly titulo: string;
  readonly nota?: string;
  readonly itens: readonly string[];
}

export interface LaunchNeighborhoodContext {
  readonly titulo: string;
  readonly fonte: string;
  readonly indicadores: readonly LaunchNeighborhoodStat[];
  readonly resumoDemanda: string;
  readonly perfisDemanda?: LaunchDemandProfiles;
}

export interface LaunchAvailabilitySummary {
  readonly disponiveis: number;
  readonly total: number;
  readonly vendidas?: number;
  readonly reservadas?: number;
  readonly permuta?: number;
  readonly referencia?: string;
}

export interface LaunchFloorTypologyGroup {
  readonly pavimento: string;
  readonly resumo: string;
  readonly metragens: string;
  readonly destaque?: boolean;
  readonly orientacaoSolar?: string;
}

export interface LaunchFloorPlan {
  id: string;
  titulo: string;
  categoria: string;
  metragem: string;
  quartos: string;
  banhos: string;
  unidades?: string;
  destaque?: string;
  precoAPartirDe?: number;
  entradaExemplo?: number;
  parcelaExemplo?: string;
  imagem: string;
  width: number;
  height: number;
  alt: string;
}

export interface Lancamento {
  slug: string;
  nome: string;
  construtora?: string;
  tagline: string;
  bairro: string;
  cidade: string;
  uf: string;
  endereco: string;
  estrutura?: string;
  projetos?: string;
  registro?: string;
  badge: string;
  secondaryBadge?: string;
  tags: string[];
  quartos: string;
  metragem: string;
  tipologias: string;
  vagas: string;
  precoAPartirDe?: number;
  entradaMinima?: number;
  precoMetroQuadrado?: string;
  precoObservacao?: string;
  entrega?: string;
  disponibilidade?: LaunchAvailabilitySummary;
  tipologiasPorPavimento?: readonly LaunchFloorTypologyGroup[];
  orientacaoSolarResumo?: string;
  plantasImplantacao?: readonly LaunchMediaItem[];
  resumo: string;
  corCapa: 'moss' | 'ipe' | 'guava';
  imagem: string;
  imagemWidth: number;
  imagemHeight: number;
  imagemAlt: string;
  diferenciais: string[];
  pilares?: LaunchPilarGroup[];
  entorno?: LaunchEntornoItem[];
  condicoesEspeciais?: string[];
  plantasObservacao?: string;
  fluxoDireto?: LaunchDirectFlowConfig;
  potencialLocacao?: LaunchRentalStudy;
  comparativoMercado?: readonly LaunchMarketBenchmarkItem[];
  comparativoObservacao?: string;
  contextoBairro?: LaunchNeighborhoodContext;
  avisosLegais?: readonly string[];
  whatsappMensagem: string;
  galeria?: LaunchMediaItem[];
  plantas?: LaunchFloorPlan[];
  bookUrl?: string;
  plantasUrls?: LaunchDocItem[];
  objetivosElegiveis?: readonly ObjetivoOption[];
  financiamentoResidencial?: boolean;
  published?: boolean;
  order?: number;
  updatedAt?: string | null;
}

export type LancamentoListSummary = Pick<
  Lancamento,
  | 'slug'
  | 'nome'
  | 'construtora'
  | 'bairro'
  | 'cidade'
  | 'badge'
  | 'secondaryBadge'
  | 'tags'
  | 'quartos'
  | 'metragem'
  | 'tipologias'
  | 'vagas'
  | 'precoAPartirDe'
  | 'entradaMinima'
  | 'precoMetroQuadrado'
  | 'entrega'
  | 'resumo'
  | 'imagem'
  | 'imagemWidth'
  | 'imagemHeight'
  | 'imagemAlt'
  | 'diferenciais'
  | 'condicoesEspeciais'
  | 'objetivosElegiveis'
  | 'financiamentoResidencial'
> & {
  readonly tipologiasDisponiveis?: readonly SingleTipologiaOption[];
};

/**
 * Derives the normalized list of canonical single typologies available in a launch,
 * inspecting structured floor-plan entries (`plantas`) first and falling back to
 * `quartos` and `tipologias` when `plantas` is empty.
 */
export function deriveAvailableTipologias(
  item: Pick<Lancamento, 'quartos' | 'tipologias' | 'plantas'>,
): SingleTipologiaOption[] {
  const discovered = new Set<SingleTipologiaOption>();

  if (item.plantas && item.plantas.length > 0) {
    for (const planta of item.plantas) {
      const plantaText = `${planta.titulo} ${planta.categoria} ${planta.quartos}`;
      for (const tipologia of deriveTipologiasFromText(plantaText)) {
        discovered.add(tipologia);
      }
    }
  }

  if (discovered.size === 0) {
    for (const tipologia of deriveTipologiasFromText(`${item.quartos} ${item.tipologias}`)) {
      discovered.add(tipologia);
    }
  }

  return SINGLE_TIPOLOGIA_OPTIONS.filter((option) => discovered.has(option));
}

function resolveItemAvailableTipologias(
  item: LancamentoListSummary,
): readonly SingleTipologiaOption[] | undefined {
  if (item.tipologiasDisponiveis && item.tipologiasDisponiveis.length > 0) {
    return item.tipologiasDisponiveis;
  }
  if ('plantas' in item) {
    const plantas = (item as Partial<Lancamento>).plantas;
    if (Array.isArray(plantas) && plantas.length > 0) {
      return deriveAvailableTipologias({
        quartos: item.quartos,
        tipologias: item.tipologias,
        plantas,
      });
    }
  }
  return undefined;
}

export function toLancamentoListSummary(item: Lancamento): LancamentoListSummary {
  const tipologiasDisponiveis = deriveAvailableTipologias(item);
  return {
    slug: item.slug,
    nome: item.nome,
    ...(item.construtora !== undefined ? { construtora: item.construtora } : {}),
    bairro: item.bairro,
    cidade: item.cidade,
    badge: item.badge,
    ...(item.secondaryBadge !== undefined ? { secondaryBadge: item.secondaryBadge } : {}),
    tags: item.tags,
    quartos: item.quartos,
    metragem: item.metragem,
    tipologias: item.tipologias,
    vagas: item.vagas,
    ...(item.precoAPartirDe !== undefined ? { precoAPartirDe: item.precoAPartirDe } : {}),
    ...(item.entradaMinima !== undefined ? { entradaMinima: item.entradaMinima } : {}),
    ...(item.precoMetroQuadrado !== undefined
      ? { precoMetroQuadrado: item.precoMetroQuadrado }
      : {}),
    ...(item.entrega !== undefined ? { entrega: item.entrega } : {}),
    resumo: item.resumo,
    imagem: item.imagem,
    imagemWidth: item.imagemWidth,
    imagemHeight: item.imagemHeight,
    imagemAlt: item.imagemAlt,
    diferenciais: item.diferenciais,
    ...(item.condicoesEspeciais !== undefined
      ? { condicoesEspeciais: item.condicoesEspeciais }
      : {}),
    ...(item.objetivosElegiveis !== undefined
      ? { objetivosElegiveis: item.objetivosElegiveis }
      : {}),
    ...(item.financiamentoResidencial !== undefined
      ? { financiamentoResidencial: item.financiamentoResidencial }
      : {}),
    ...(tipologiasDisponiveis.length > 0 ? { tipologiasDisponiveis } : {}),
  };
}

export const WHATSAPP_NUMBER = '5531995519487';

export function buildWhatsAppUrl(mensagem: string, utmParams?: UtmParams): string {
  const params = new URLSearchParams();
  if (utmParams?.utmSource) {
    params.set('utm_source', utmParams.utmSource);
  }
  if (utmParams?.utmMedium) {
    params.set('utm_medium', utmParams.utmMedium);
  }
  if (utmParams?.utmCampaign) {
    params.set('utm_campaign', utmParams.utmCampaign);
  }
  const utmQuery = params.toString();
  const base = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`;
  return utmQuery ? `${base}&${utmQuery}` : base;
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export const LANCAMENTOS: Lancamento[] = [
  {
    slug: 'prime-view',
    nome: 'Prime View',
    construtora: 'Novolar · Grupo Patrimar',
    tagline: 'Vista panorâmica no Estoril com lazer completo entregue decorado.',
    bairro: 'Estoril',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: 'Rua Paulo Piedade Campos, 2160',
    estrutura: 'Terreno de 5.855,90 m² · 2 torres · 2 elevadores por torre',
    registro:
      'Memorial de Incorporação R-4 da matrícula 167.015 (1º Ofício de Registro de Imóveis de BH) · Patrimônio de Afetação AV-6 · CRECI Patrimar 54.815',
    badge: 'Lançamento',
    tags: ['Vista panorâmica', 'Lazer completo', 'Portaria 24h'],
    quartos: '1 e 2 quartos com suíte',
    metragem: '49,38 a 103,54 m²',
    tipologias: 'Tipo, Garden, PCD e Cobertura Linear',
    vagas: '1 e 2 vagas',
    precoAPartirDe: 484676,
    entradaMinima: 38774,
    entrega: 'abril/2028',
    objetivosElegiveis: ['Sair do aluguel', 'Dar um upgrade'],
    financiamentoResidencial: true,
    resumo:
      'Condomínio residencial no Estoril implantado em terreno de 5.855,90 m² com 2 torres e 2 elevadores por torre. Reúne 7 opções de plantas entre Tipo, Garden, PCD e Cobertura Linear de 49,38 a 103,54 m², com áreas comuns entregues mobiliadas e decoradas a 2 minutos a pé da Av. Barão Homem de Melo.',
    corCapa: 'moss',
    imagem: '/images/lancamentos/prime-view/cover.webp',
    imagemWidth: 800,
    imagemHeight: 480,
    imagemAlt: 'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
    diferenciais: [
      'Lazer completo entregue mobiliado e decorado: piscinas adulto e infantil, prainha, solarium, salão de festas, churrasqueira, espaço gourmet, espaço fogo, academia, Crossfit Zone, Praça dos Esportes, espaço kids, playground, espaço piquenique, pet place e Mind Space',
      'Praticidade no dia a dia: coworking, espaço influencer, Novomarket, guarda-entregas, bicicletário com bike wash, horta e pomar compartilhados, ferramentas compartilhadas, app Novolar Conecta e previsão de Wi-Fi nas áreas comuns',
      'Segurança e sustentabilidade (Selo Sempre Verde): portaria 24h com eclusa de veículos e pedestres, câmeras, previsão de placas fotovoltaicas, LED com sensor, dual flux, economizadores e previsão de medição individualizada de água',
      'Acabamento dos apartamentos: sala integrada com janela ampla, porcelanato na sala, cozinha e banheiros, bancadas em granito e previsão de ar-condicionado nos quartos',
    ],
    pilares: [
      {
        id: 'lazer',
        label: 'Lazer',
        itens: [
          'Piscinas adulto e infantil',
          'Prainha e solarium',
          'Salão de festas',
          'Churrasqueira',
          'Espaço gourmet',
          'Espaço fogo',
          'Academia e Crossfit Zone',
          'Praça dos Esportes',
          'Espaço kids e playground',
          'Espaço piquenique',
          'Pet place',
          'Mind Space',
        ],
      },
      {
        id: 'praticidade',
        label: 'Praticidade & Serviços',
        itens: [
          'Áreas comuns mobiliadas e decoradas',
          'Coworking',
          'Espaço influencer',
          'Novomarket',
          'Guarda-entregas',
          'Bicicletário com bike wash',
          'Horta e pomar compartilhados',
          'Ferramentas compartilhadas',
          'App Novolar Conecta',
          'Previsão de Wi-Fi nas áreas comuns',
        ],
      },
      {
        id: 'seguranca',
        label: 'Segurança & Sustentabilidade',
        itens: [
          'Portaria 24h com eclusa para veículos e pedestres',
          'Sistema de câmeras',
          'Selo Sempre Verde',
          'Previsão de placas fotovoltaicas',
          'Iluminação em LED com sensor',
          'Sistema dual flux',
          'Dispositivos economizadores de água',
          'Previsão de medição individualizada de água',
        ],
      },
      {
        id: 'acabamentos',
        label: 'Apartamento & Acabamentos',
        itens: [
          'Sala integrada com janela ampla',
          'Porcelanato na sala, cozinha e banheiros',
          'Bancadas em granito',
          'Previsão para ar-condicionado nos quartos',
        ],
      },
    ],
    entorno: [
      { local: 'Arena Foot Beer Estoril', tempo: '2 min', modo: 'a-pe' },
      { local: 'Saída para Av. Barão Homem de Melo', tempo: '2 min', modo: 'a-pe' },
      { local: 'Arena BH Beach', tempo: '6 min', modo: 'a-pe' },
      { local: 'Padaria Pandeli', tempo: '8 min', modo: 'a-pe' },
      { local: 'Droga Raia', tempo: '8 min', modo: 'a-pe' },
      { local: 'Coleguium Buritis', tempo: '10 min', modo: 'a-pe' },
      { local: 'Newton Paiva', tempo: '3 min', modo: 'carro' },
      { local: 'UPA Oeste', tempo: '3 min', modo: 'carro' },
      { local: 'Shopping Paragem', tempo: '4 min', modo: 'carro' },
      { local: 'EPA Supermercado', tempo: '5 min', modo: 'carro' },
      { local: 'Saída para Av. Raja Gabaglia', tempo: '5 min', modo: 'carro' },
      { local: 'Colégio Batista Mineiro', tempo: '6 min', modo: 'carro' },
      { local: 'Madero', tempo: '6 min', modo: 'carro' },
      { local: 'UniBH', tempo: '7 min', modo: 'carro' },
      { local: 'Mercado da Boca', tempo: '7 min', modo: 'carro' },
      { local: 'Colégio Magnum', tempo: '8 min', modo: 'carro' },
    ],
    whatsappMensagem:
      'Oi! Gostaria de receber as plantas e a tabela atualizada do Prime View (Estoril).',
    fluxoDireto: {
      modelo: 'Compra direta com a incorporadora',
      valorPadrao: 484676,
      valorMinimo: 484676,
      valorMaximo: 1114288,
      passo: 2000,
      sinalPercentual: 8,
      sinalParcelas: 1,
      prazosMeses: [19],
      planoHibridoMensalPercentual: 24,
      planoHibridoAnualPercentual: 3,
      planoHibridoAnuaisMeses: [10],
      planoHibridoChavesPercentual: 65,
      inccSimuladoAnual: 0.05,
      tabelaReferencia: 'Tabela de referência',
      tabelaValidaAte: '2026-12-31',
      observacao:
        'Simulação comercial direta com a incorporadora (sem juros remuneratórios). O cenário de 5% a.a. de INCC é apenas ilustrativo (não é previsão de índice) e não inclui vaga opcional, ITBI ou escritura. Tabela de referência válida até 31/12/2026.',
    },
    galeria: [
      {
        url: '/images/lancamentos/prime-view/vista-aerea.webp',
        alt: 'Vista aérea em perspectiva do Prime View no Estoril com vista panorâmica para Belo Horizonte',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/piscina.webp',
        alt: 'Piscina adulto com solarium e vista da torre do Prime View no Estoril',
        width: 800,
        height: 550,
      },
      {
        url: '/images/lancamentos/prime-view/deck-piscina.webp',
        alt: 'Deck da piscina com espreguiçadeiras e paisagismo no Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/piscina-infantil.webp',
        alt: 'Piscina infantil integrada ao deck molhado e área de descanso do Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/espaco-gourmet.webp',
        alt: 'Espaço gourmet panorâmico mobiliado e decorado com vista para Belo Horizonte',
        width: 800,
        height: 1050,
      },
      {
        url: '/images/lancamentos/prime-view/salao-festas.webp',
        alt: 'Salão de festas entregue mobiliado e decorado com vista para a área verde do Prime View',
        width: 1400,
        height: 2016,
      },
      {
        url: '/images/lancamentos/prime-view/churrasqueira.webp',
        alt: 'Espaço churrasqueira com bancada e banquetas altas no Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/living-integrado.webp',
        alt: 'Salas de estar e jantar integradas à cozinha do Prime View',
        width: 802,
        height: 1283,
      },
      {
        url: '/images/lancamentos/prime-view/cozinha.webp',
        alt: 'Cozinha e área de serviço integradas com bancada em granito no Prime View',
        width: 1400,
        height: 2038,
      },
      {
        url: '/images/lancamentos/prime-view/suite.webp',
        alt: 'Suíte decorada com iluminação aconchegante dos apartamentos do Prime View',
        width: 1400,
        height: 2038,
      },
      {
        url: '/images/lancamentos/prime-view/quarto-decorado.webp',
        alt: 'Segundo quarto decorado dos apartamentos de 2 quartos do Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/garden.webp',
        alt: 'Área externa privativa de unidade Garden do Prime View',
        width: 800,
        height: 1277,
      },
      {
        url: '/images/lancamentos/prime-view/academia.webp',
        alt: 'Academia equipada com esteiras, bicicletas e vista panorâmica no Prime View',
        width: 1400,
        height: 1030,
      },
      {
        url: '/images/lancamentos/prime-view/crossfit-zone.webp',
        alt: 'Crossfit Zone ao ar livre cercada por área verde no Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/praca-esportes.webp',
        alt: 'Praça de esportes com mesa de ping-pong e jogos ao ar livre no Prime View',
        width: 800,
        height: 652,
      },
      {
        url: '/images/lancamentos/prime-view/espaco-fogo.webp',
        alt: 'Espaço fogo ao ar livre para convivência ao entardecer no Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/playground.webp',
        alt: 'Playground colorido integrado à área de lazer térrea do Prime View',
        width: 800,
        height: 673,
      },
      {
        url: '/images/lancamentos/prime-view/espaco-kids.webp',
        alt: 'Espaço kids coberto, mobiliado e decorado para crianças no Prime View',
        width: 800,
        height: 607,
      },
      {
        url: '/images/lancamentos/prime-view/pet-place.webp',
        alt: 'Pet place gramado e cercado com equipamentos de agilidade no Prime View',
        width: 1400,
        height: 2038,
      },
      {
        url: '/images/lancamentos/prime-view/coworking.webp',
        alt: 'Coworking climatizado com estações de trabalho compartilhadas no Prime View',
        width: 800,
        height: 640,
      },
      {
        url: '/images/lancamentos/prime-view/espaco-influencer.webp',
        alt: 'Espaço Influencer equipado com iluminação e fundo chroma key no Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/espaco-beauty.webp',
        alt: 'Espaço Beauty privativo com lavatório e espelhos no Prime View',
        width: 800,
        height: 1278,
      },
      {
        url: '/images/lancamentos/prime-view/ferramentas-compartilhadas.webp',
        alt: 'Sala de ferramentas compartilhadas equipada para pequenos reparos no Prime View',
        width: 800,
        height: 640,
      },
      {
        url: '/images/lancamentos/prime-view/minimercado.webp',
        alt: 'Minimercado de autoatendimento dentro do condomínio Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/prime-view/portaria.webp',
        alt: 'Portaria contemporânea com guarita, eclusa de pedestres e acesso de veículos no Prime View',
        width: 800,
        height: 539,
      },
      {
        url: '/images/lancamentos/prime-view/implantacao.webp',
        alt: 'Planta de implantação do Prime View mostrando as duas torres e os itens de lazer e conveniência',
        width: 801,
        height: 565,
      },
    ],
    plantas: [
      {
        id: 'prime-view-tipo-49',
        titulo: 'Tipo 49,38 m²',
        categoria: '2 Quartos',
        metragem: '49,38 m²',
        quartos: '2 quartos com suíte',
        banhos: '2 banhos',
        unidades: 'Finais 01, 02, 07 e 08 · Torres 1 e 2',
        destaque: 'Sala integrada com janela ampla',
        imagem: '/images/lancamentos/prime-view/planta-tipo-49m2.webp',
        width: 491,
        height: 489,
        alt: 'Planta humanizada do apartamento Tipo 49,38 m² (2 quartos com suíte) do Prime View',
      },
      {
        id: 'prime-view-tipo-51',
        titulo: 'Tipo 51,67 m²',
        categoria: '2 Quartos',
        metragem: '51,67 m²',
        quartos: '2 quartos com suíte',
        banhos: '2 banhos',
        unidades: 'Finais 03, 04, 05 e 06 · Torres 1 e 2',
        destaque: 'Planta ampliada com suíte',
        imagem: '/images/lancamentos/prime-view/planta-tipo-51m2.webp',
        width: 1400,
        height: 896,
        alt: 'Planta humanizada do apartamento Tipo 51,67 m² (2 quartos com suíte) do Prime View',
      },
      {
        id: 'prime-view-garden-56',
        titulo: 'Garden 56,77 m²',
        categoria: 'Garden',
        metragem: '56,77 m²',
        quartos: '1 quarto',
        banhos: '1 banho',
        unidades: 'Unidade 103 · Torres 1 e 2',
        destaque: 'Área externa privativa descoberta',
        imagem: '/images/lancamentos/prime-view/planta-garden-56m2.webp',
        width: 491,
        height: 465,
        alt: 'Planta humanizada do apartamento Garden 56,77 m² (1 quarto) do Prime View',
      },
      {
        id: 'prime-view-garden-57',
        titulo: 'Garden 57,57 m²',
        categoria: 'Garden',
        metragem: '57,57 m²',
        quartos: '2 quartos com suíte',
        banhos: '2 banhos',
        unidades: 'Unidades 101, 102, 107 e 108 · Torres 1 e 2',
        destaque: 'Terraço descoberto privativo',
        imagem: '/images/lancamentos/prime-view/planta-garden-57m2.webp',
        width: 1220,
        height: 1200,
        alt: 'Planta humanizada do apartamento Garden 57,57 m² (2 quartos com suíte) do Prime View',
      },
      {
        id: 'prime-view-garden-72',
        titulo: 'Garden 72,27 m²',
        categoria: 'Garden',
        metragem: '72,27 m²',
        quartos: '2 quartos com suíte',
        banhos: '2 banhos',
        unidades: 'Unidades 104, 105 e 106 · Torres 1 e 2',
        destaque: 'Terraço descoberto amplo',
        imagem: '/images/lancamentos/prime-view/planta-garden-72m2.webp',
        width: 1400,
        height: 992,
        alt: 'Planta humanizada do apartamento Garden 72,27 m² (2 quartos com suíte) do Prime View',
      },
      {
        id: 'prime-view-pcd-49',
        titulo: 'PCD 49,38 m²',
        categoria: 'PCD',
        metragem: '49,38 m²',
        quartos: '1 quarto e 1 escritório',
        banhos: '1 banho adaptado',
        unidades: 'Unidades 801, 901, 902, 907 e 908 · Torre 1',
        destaque: 'Planta adaptada com escritório',
        imagem: '/images/lancamentos/prime-view/planta-pcd-49m2.webp',
        width: 1220,
        height: 1158,
        alt: 'Planta humanizada do apartamento PCD 49,38 m² (1 quarto e 1 escritório) do Prime View',
      },
      {
        id: 'prime-view-cobertura-103',
        titulo: 'Cobertura Linear 103,54 m²',
        categoria: 'Cobertura',
        metragem: '103,54 m²',
        quartos: '2 quartos com suíte',
        banhos: '2 banhos',
        unidades: 'Unidade 1004 · Torre 2',
        destaque: 'Terraço panorâmico linear',
        imagem: '/images/lancamentos/prime-view/planta-cobertura-103m2.webp',
        width: 1400,
        height: 726,
        alt: 'Planta humanizada da Cobertura Linear 103,54 m² (2 quartos com suíte) do Prime View',
      },
    ],
    published: true,
    order: 1,
  },
  {
    slug: 'upside-square',
    nome: 'Upside Square',
    construtora: 'Patrimar',
    tagline: 'Essencial é viver bem.',
    bairro: 'Santa Efigênia',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: 'Rua Domingos Vieira, nº 176',
    estrutura: 'Torre única · Terreno de 1.453,35 m² · 4º ao 21º pavimento',
    projetos: 'Torres Miranda (Arquitetura), Piacesi (Áreas Comuns) e Forma Garden (Paisagismo)',
    badge: 'Lançamento',
    tags: ['Certificado EDGE', 'Torre única', 'Lazer completo'],
    quartos: 'Studios, 1 quarto e 2 suítes',
    metragem: '30,10 a 122,25 m²',
    tipologias: 'Studio, 1 Quarto, 2 Suítes, Garden e High Garden',
    vagas: 'Sob consulta conforme tipologia',
    precoAPartirDe: 596403,
    entradaMinima: 47712,
    entrega: 'Março/2030',
    objetivosElegiveis: ['Dar um upgrade', 'Investir'],
    financiamentoResidencial: true,
    resumo:
      'Torre única do 4º ao 21º pavimento em terreno de 1.453,35 m² no coração de Santa Efigênia, assinada por Torres Miranda (Arquitetura), Piacesi (Áreas Comuns) e Forma Garden (Paisagismo). Conta com certificação internacional EDGE, plantas de 30,10 a 122,25 m² e mobilidade a pé para a Praça Floriano Peixoto, Hospital da Unimed e Shopping Boulevard.',
    corCapa: 'ipe',
    imagem: '/images/lancamentos/upside-square/cover.webp',
    imagemWidth: 640,
    imagemHeight: 400,
    imagemAlt:
      'Fachada contemporânea do residencial Upside Square no bairro Santa Efigênia, Belo Horizonte',
    diferenciais: [
      'Lazer completo: piscina climatizada, solarium, fitness, fitness externo, espaço grill, espaço gourmet, terraço gourmet, espaço fogo e playground',
      'Praticidade incluída e pay-per-use: I-storage/guarda-entregas, lavanderia compartilhada, coworking/espaço conteúdo, bicicletário, 2 e-bikes e 2 patinetes elétricos compartilhados, tool sharing, pet place, app Meu Patrimar, Grab & Go, manutenção básica e Maid Service',
      'Segurança e sustentabilidade (Certificação EDGE): guarita 24h, antecâmara para pedestres, delivery independente, CFTV, Patrimar Access com biometria e reconhecimento facial, 25% de economia de energia, 26% de economia de água, placas fotovoltaicas, dual flux e previsão de recarga para carro elétrico',
      'Infraestrutura nos apartamentos: medição individualizada de água e previsão para ar-condicionado',
    ],
    pilares: [
      {
        id: 'lazer',
        label: 'Lazer',
        itens: [
          'Piscina climatizada',
          'Solarium',
          'Fitness',
          'Fitness externo',
          'Espaço grill',
          'Espaço gourmet',
          'Terraço gourmet',
          'Espaço fogo',
          'Playground',
        ],
      },
      {
        id: 'praticidade',
        label: 'Praticidade & Serviços',
        itens: [],
        subgrupos: [
          {
            titulo: 'Incluídos no condomínio',
            itens: [
              'I-storage / guarda-entregas',
              'Lavanderia compartilhada',
              'Coworking / espaço conteúdo',
              'Bicicletário',
              '2 e-bikes e 2 patinetes elétricos compartilhados',
              'Tool sharing',
              'Pet place',
              'App Meu Patrimar',
            ],
          },
          {
            titulo: 'Pay-per-use',
            itens: ['Grab & Go', 'Manutenção básica', 'Maid Service'],
          },
        ],
      },
      {
        id: 'seguranca',
        label: 'Segurança & Sustentabilidade',
        itens: [
          'Guarita 24h com antecâmara para pedestres',
          'Delivery independente e CFTV',
          'Patrimar Access com biometria e reconhecimento facial',
          'Certificação EDGE: 25% economia de energia e 26% economia de água',
          'Placas fotovoltaicas',
          'Sistema dual flux',
          'Previsão para recarga de carro elétrico',
          'Medição individualizada de água',
          'Previsão para ar-condicionado',
        ],
      },
    ],
    entorno: [
      { local: 'Praça Floriano Peixoto', tempo: '3 min', modo: 'a-pe' },
      { local: 'Hospital da PM', tempo: '4 min', modo: 'a-pe' },
      { local: 'Chopp da Fábrica', tempo: '4 min', modo: 'a-pe' },
      { local: 'Tem Hortifrutti', tempo: '5 min', modo: 'a-pe' },
      { local: 'Hospital da Unimed', tempo: '5 min', modo: 'a-pe' },
      { local: 'Santa Casa de BH', tempo: '6 min', modo: 'a-pe' },
      { local: 'Faculdades Dom Helder Câmara', tempo: '6 min', modo: 'a-pe' },
      { local: 'Cobasi', tempo: '6 min', modo: 'a-pe' },
      { local: 'Shopping Boulevard', tempo: '7 min', modo: 'a-pe' },
      { local: 'Teatro Sesiminas', tempo: '7 min', modo: 'a-pe' },
      { local: 'Shopping Boulevard', tempo: '3 min', modo: 'carro' },
      { local: 'Hospital da Unimed', tempo: '3 min', modo: 'carro' },
      { local: 'Santa Casa', tempo: '3 min', modo: 'carro' },
      { local: 'Laboratório Hermes Pardini', tempo: '5 min', modo: 'carro' },
      { local: 'Faculdade de Medicina da UFMG', tempo: '6 min', modo: 'carro' },
      { local: 'Hospital João XXIII', tempo: '7 min', modo: 'carro' },
      { local: 'Parque Municipal', tempo: '7 min', modo: 'carro' },
    ],
    condicoesEspeciais: [
      'Studios a partir de R$ 596.403 (Studio 502 · 30,10 m² · entrada a partir de R$ 47.712)',
      'Fluxo de obra estruturado com entrega prevista para março de 2030',
      'Opções de 1 quarto, 2 suítes, Garden e High Garden com tabela disponível sob consulta',
    ],
    whatsappMensagem:
      'Oi! Gostaria de receber as plantas, valores e condições do Upside Square (Santa Efigênia).',
    galeria: [
      {
        url: '/images/lancamentos/upside-square/piscina-climatizada.webp',
        alt: 'Piscina climatizada com vista panorâmica para Belo Horizonte no Upside Square',
        width: 800,
        height: 467,
      },
      {
        url: '/images/lancamentos/upside-square/espaco-gourmet.webp',
        alt: 'Salão gourmet amplo entregue mobiliado e decorado no Upside Square',
        width: 803,
        height: 331,
      },
      {
        url: '/images/lancamentos/upside-square/piscina-vista-ampla.webp',
        alt: 'Área da piscina climatizada integrada ao espaço grill e academia no Upside Square',
        width: 803,
        height: 584,
      },
      {
        url: '/images/lancamentos/upside-square/fachada-tarde.webp',
        alt: 'Fachada contemporânea da torre única do Upside Square ao entardecer no Santa Efigênia',
        width: 803,
        height: 1282,
      },
      {
        url: '/images/lancamentos/upside-square/espaco-grill.webp',
        alt: 'Espaço grill contemporâneo entregue mobiliado e decorado no Upside Square',
        width: 802,
        height: 812,
      },
      {
        url: '/images/lancamentos/upside-square/terraco-gourmet.webp',
        alt: 'Terraço do espaço gourmet ao entardecer no Upside Square em Santa Efigênia',
        width: 800,
        height: 426,
      },
      {
        url: '/images/lancamentos/upside-square/fitness.webp',
        alt: 'Espaço fitness interno equipado com vista para o Santa Efigênia no Upside Square',
        width: 803,
        height: 1281,
      },
      {
        url: '/images/lancamentos/upside-square/fitness-externo.webp',
        alt: 'Área de fitness externo para treinos funcionais ao ar livre no Upside Square',
        width: 801,
        height: 534,
      },
      {
        url: '/images/lancamentos/upside-square/coworking.webp',
        alt: 'Coworking e espaço conteúdo compartilhado no condomínio Upside Square',
        width: 802,
        height: 422,
      },
      {
        url: '/images/lancamentos/upside-square/lavanderia.webp',
        alt: 'Lavanderia compartilhada equipada no Upside Square',
        width: 388,
        height: 408,
      },
      {
        url: '/images/lancamentos/upside-square/grab-and-go.webp',
        alt: 'Mercadinho Grab & Go pay-per-use no condomínio Upside Square',
        width: 387,
        height: 410,
      },
      {
        url: '/images/lancamentos/upside-square/bicicletario.webp',
        alt: 'Bicicletário com bicicletas e patinetes elétricos compartilhados no Upside Square',
        width: 752,
        height: 512,
      },
      {
        url: '/images/lancamentos/upside-square/playground.webp',
        alt: 'Playground ao ar livre com área verde no Upside Square',
        width: 505,
        height: 501,
      },
      {
        url: '/images/lancamentos/upside-square/pet-place.webp',
        alt: 'Pet place gramado dedicado aos animais de estimação no Upside Square',
        width: 427,
        height: 285,
      },
      {
        url: '/images/lancamentos/upside-square/hall-entrada.webp',
        alt: 'Hall de entrada social com portaria e controle de acesso no Upside Square',
        width: 801,
        height: 528,
      },
      {
        url: '/images/lancamentos/upside-square/apartamento-decorado.webp',
        alt: 'Perspectiva ilustrada de unidade decorada com sala de jantar e dormitório no Upside Square',
        width: 803,
        height: 1282,
      },
      {
        url: '/images/lancamentos/upside-square/studio-decorado.webp',
        alt: 'Perspectiva ilustrada de unidade Studio integrada com vista urbana no Upside Square',
        width: 800,
        height: 452,
      },
      {
        url: '/images/lancamentos/upside-square/living-studio.webp',
        alt: 'Sala de estar e jantar integrada com marcenaria contemporânea no Upside Square',
        width: 803,
        height: 1065,
      },
      {
        url: '/images/lancamentos/upside-square/living-2-suites.webp',
        alt: 'Living integrado com cozinha e sala de jantar em apartamento de 2 suítes no Upside Square',
        width: 671,
        height: 452,
      },
      {
        url: '/images/lancamentos/upside-square/suite-decorado.webp',
        alt: 'Suíte máster decorada com closet envidraçado e iluminação embutida no Upside Square',
        width: 673,
        height: 450,
      },
      {
        url: '/images/lancamentos/upside-square/home-office-decorado.webp',
        alt: 'Ambiente de estar e home office com iluminação natural no Upside Square',
        width: 671,
        height: 313,
      },
      {
        url: '/images/lancamentos/upside-square/terraco-high-garden.webp',
        alt: 'Terraço descoberto privativo das unidades High Garden ao pôr do sol no Upside Square',
        width: 803,
        height: 1280,
      },
    ],
    plantas: [
      {
        id: 'upside-studio-30',
        titulo: 'Studio 30 m²',
        categoria: 'Studio',
        metragem: '30,10 a 35,33 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        unidades: 'Studio 502 · Finais 01 a 04, 07 e 08',
        destaque: 'Ambiente integrado com bancada gourmet',
        precoAPartirDe: 596403,
        entradaExemplo: 47712,
        parcelaExemplo: '34x R$ 965 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-studio-30m2.webp',
        width: 600,
        height: 654,
        alt: 'Planta humanizada do Studio 30 m² (30,10 a 35,33 m²) do Upside Square',
      },
      {
        id: 'upside-studio-32',
        titulo: 'Studio 32 m²',
        categoria: 'Studio',
        metragem: '32,07 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        unidades: 'Final 11 (apts 511 a 1411)',
        destaque: 'Layout longitudinal funcional',
        precoAPartirDe: 648270,
        entradaExemplo: 51861,
        parcelaExemplo: '34x R$ 1.049 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-studio-32m2.webp',
        width: 640,
        height: 438,
        alt: 'Planta humanizada do Studio 32 m² (32,07 m²) do Upside Square',
      },
      {
        id: 'upside-studio-33',
        titulo: 'Studio 33 m²',
        categoria: 'Studio',
        metragem: '33,05 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        unidades: 'Final 10 (apts 510 a 1410)',
        destaque: 'Área de estar ampliada',
        precoAPartirDe: 674151,
        entradaExemplo: 53931,
        parcelaExemplo: '34x R$ 1.091 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-studio-33m2.webp',
        width: 679,
        height: 440,
        alt: 'Planta humanizada do Studio 33 m² (33,05 m²) do Upside Square',
      },
      {
        id: 'upside-studio-garden-39',
        titulo: 'Studio Garden 39 m²',
        categoria: 'Garden',
        metragem: '38,89 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        unidades: 'Apts 401 a 404, 407 e 408',
        destaque: 'Terraço descoberto privativo',
        precoAPartirDe: 643021,
        entradaExemplo: 51442,
        parcelaExemplo: '34x R$ 1.040 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-studio-garden-39m2.webp',
        width: 542,
        height: 630,
        alt: 'Planta humanizada do Studio Garden 39 m² (38,89 m²) do Upside Square',
      },
      {
        id: 'upside-studio-garden-40',
        titulo: 'Studio Garden 40 m²',
        categoria: 'Garden',
        metragem: '40 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        unidades: 'Apt 410',
        destaque: 'Terraço descoberto privativo',
        imagem: '/images/lancamentos/upside-square/planta-studio-garden-40m2.webp',
        width: 716,
        height: 418,
        alt: 'Planta humanizada do Studio Garden 40 m² do Upside Square',
      },
      {
        id: 'upside-1-quarto-40',
        titulo: '1 Quarto 40 m²',
        categoria: '1 Quarto',
        metragem: '38,84 a 40,44 m²',
        quartos: '1 quarto',
        banhos: '1 banho',
        unidades: 'Apts 1603 a 2103',
        destaque: 'Andares altos com quarto separado',
        precoAPartirDe: 927678,
        entradaExemplo: 74213,
        parcelaExemplo: '34x R$ 1.501 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-1-quarto-40m2.webp',
        width: 328,
        height: 834,
        alt: 'Planta humanizada do apartamento 1 Quarto 40 m² (38,84 a 40,44 m²) do Upside Square',
      },
      {
        id: 'upside-garden-1-quarto-58',
        titulo: 'Garden 1 Quarto 58 m²',
        categoria: 'Garden',
        metragem: '58,66 m²',
        quartos: '1 quarto',
        banhos: '1 banho',
        unidades: 'Apt 409',
        destaque: 'Terraço descoberto amplo',
        precoAPartirDe: 895839,
        entradaExemplo: 71667,
        parcelaExemplo: '34x R$ 1.449 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-garden-1-quarto-58m2.webp',
        width: 496,
        height: 717,
        alt: 'Planta humanizada do Garden 1 Quarto 58 m² (58,66 m²) do Upside Square',
      },
      {
        id: 'upside-2-suites-58',
        titulo: '2 Suítes 58 m²',
        categoria: '2 Suítes',
        metragem: '58,06 a 66,62 m²',
        quartos: '2 suítes',
        banhos: '2 banhos + lavabo',
        unidades: 'Apts 612 a 1412',
        destaque: '2 suítes independentes + lavabo',
        precoAPartirDe: 1097902,
        entradaExemplo: 87832,
        parcelaExemplo: '34x R$ 1.776 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-2-suites-58m2.webp',
        width: 660,
        height: 401,
        alt: 'Planta humanizada do apartamento 2 Suítes 58 m² (58,06 a 66,62 m²) do Upside Square',
      },
      {
        id: 'upside-garden-2-suites-62',
        titulo: 'Garden 2 Suítes 62 m²',
        categoria: 'Garden',
        metragem: '62,23 m²',
        quartos: '2 suítes',
        banhos: '2 banhos + lavabo',
        unidades: 'Apt 512',
        destaque: 'Terraço descoberto privativo',
        imagem: '/images/lancamentos/upside-square/planta-garden-2-suites-62m2.webp',
        width: 713,
        height: 427,
        alt: 'Planta humanizada do Garden 2 Suítes 62 m² (62,23 m²) do Upside Square',
      },
      {
        id: 'upside-garden-2-suites-66',
        titulo: 'Garden 2 Suítes 66 m²',
        categoria: 'Garden',
        metragem: '66,18 m²',
        quartos: '2 suítes',
        banhos: '2 banhos + lavabo',
        unidades: 'Apt 513',
        destaque: 'Terraço descoberto + lavabo',
        precoAPartirDe: 1186754,
        entradaExemplo: 94940,
        parcelaExemplo: '34x R$ 1.920 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-garden-2-suites-66m2.webp',
        width: 340,
        height: 625,
        alt: 'Planta humanizada do Garden 2 Suítes 66 m² (66,18 m²) do Upside Square',
      },
      {
        id: 'upside-high-garden-1-quarto-62',
        titulo: 'High Garden 1 Quarto 62 m²',
        categoria: 'High Garden',
        metragem: '62,30 m²',
        quartos: '1 quarto',
        banhos: '1 banho',
        unidades: 'Apt 1503 (15º andar)',
        destaque: 'Terraço panorâmico em andar alto',
        precoAPartirDe: 1104158,
        entradaExemplo: 88333,
        parcelaExemplo: '34x R$ 1.786 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-high-garden-1-quarto-62m2.webp',
        width: 355,
        height: 629,
        alt: 'Planta humanizada do High Garden 1 Quarto 62 m² (62,30 m²) do Upside Square',
      },
      {
        id: 'upside-high-garden-1-suite-109',
        titulo: 'High Garden 1 Suíte 109 m²',
        categoria: 'High Garden',
        metragem: '109,46 m²',
        quartos: '2 quartos (1 suíte)',
        banhos: '2 banhos',
        unidades: 'Apt 1501 (15º andar)',
        destaque: 'Amplo terraço descoberto em L',
        precoAPartirDe: 1812864,
        entradaExemplo: 145028,
        parcelaExemplo: '34x R$ 2.933 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-high-garden-1-suite-109m2.webp',
        width: 440,
        height: 601,
        alt: 'Planta humanizada do High Garden 1 Suíte 109 m² (109,46 m²) do Upside Square',
      },
      {
        id: 'upside-high-garden-2-suites-122',
        titulo: 'High Garden 2 Suítes 122 m²',
        categoria: 'High Garden',
        metragem: '122,25 m²',
        quartos: '2 suítes',
        banhos: '2 banhos + lavabo',
        unidades: 'Apt 1502 (15º andar)',
        destaque: 'Maior terraço panorâmico da torre',
        precoAPartirDe: 1979666,
        entradaExemplo: 158375,
        parcelaExemplo: '34x R$ 3.202 + 5 interm.',
        imagem: '/images/lancamentos/upside-square/planta-high-garden-2-suites-122m2.webp',
        width: 508,
        height: 782,
        alt: 'Planta humanizada do High Garden 2 Suítes 122 m² (122,25 m²) do Upside Square',
      },
    ],
    fluxoDireto: {
      modelo: 'Compra direta com a incorporadora',
      valorPadrao: 596403,
      valorMinimo: 596403,
      valorMaximo: 1979666,
      passo: 2000,
      sinalPercentual: 8,
      sinalParcelas: 1,
      prazosMeses: [37],
      planoHibridoMensalPercentual: 10,
      planoHibridoAnualPercentual: 2.8,
      planoHibridoAnuaisMeses: [6, 12, 18, 24, 30],
      planoHibridoChavesPercentual: 68,
      inccSimuladoAnual: 0.05,
      tabelaReferencia: 'Tabela nº 03/2026',
      tabelaValidaAte: '2026-11-30',
      observacao:
        'Simulação comercial direta com a incorporadora (sem juros remuneratórios), baseada na Tabela nº 03/2026 (válida até 30/11/2026). O cenário de 5% a.a. de INCC é apenas ilustrativo (não é previsão de índice) e não inclui vagas opcionais, ITBI ou escritura. O mobiliário das áreas comuns (R$ 15.535 em 12 parcelas mensais a partir de 10/08/2028) é cobrado à parte e não compõe o valor total.',
    },
    published: true,
    order: 2,
  },
  {
    slug: 'horizon',
    nome: 'Horizon',
    construtora: 'Novolar · Grupo Patrimar',
    tagline: 'Seu novo ponto alto.',
    bairro: 'Serrano',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: 'Rua Imperial, nº 250',
    estrutura:
      'Torre única · Terreno de 6.673 m² · 4 elevadores · Área de preservação permanente no entorno',
    badge: 'Lançamento',
    tags: ['Torre única', 'Vista livre', 'Lazer completo'],
    quartos: '1 e 2 quartos com suíte',
    metragem: '52,36 a 83,34 m²',
    tipologias: 'Tipo com varanda e Garden',
    vagas: '1 vaga (2 nas garden; PNE sem vaga)',
    precoAPartirDe: 451315,
    entradaMinima: 22566,
    entrega: 'novembro/2028',
    objetivosElegiveis: ['Sair do aluguel', 'Dar um upgrade'],
    financiamentoResidencial: true,
    resumo:
      'Torre única em terreno de 6.673 m² com 4 elevadores e área de preservação permanente no entorno no bairro Serrano. Oferece 6 plantas entre apartamentos Tipo com varanda e Garden de 52,36 a 83,34 m², lazer completo e comodidades integradas a poucos minutos da Av. Abílio Machado. Preço de partida referente ao apto 111 (Garden de 1 quarto, 52,71 m²).',
    corCapa: 'guava',
    imagem: '/images/lancamentos/horizon/cover.webp',
    imagemWidth: 640,
    imagemHeight: 400,
    imagemAlt:
      'Fachada da torre única do residencial Horizon cercado por área verde no bairro Serrano, Belo Horizonte',
    diferenciais: [
      'Lazer completo: piscinas adulto e infantil, prainha, solarium, salão de festas com varanda, churrasqueira, espaço gourmet com varanda/terraço, espaço kids, playground, sauna e descanso, espaço massagem, spa, ducha e academia',
      'Comodidades inclusas e sob demanda: bicicletário, bike wash, ferramentas compartilhadas, coworking, espaço beauty, espaço massagem, guarda-entregas, app Novolar Conecta, além de Novomarket e lavanderia sob demanda',
      'Segurança e sustentabilidade (Selo Sempre Verde): portaria 24h, eclusa de veículos e pedestres, hall enclausurado, câmeras, fechadura eletromagnética, previsão para placas fotovoltaicas, LED com sensor, dual flux, economizadores e previsão de medição individualizada de água e gás',
      'Acabamento dos apartamentos: salas integradas, varandas em todas as unidades, porcelanato na sala, varanda, cozinha e banheiros, bancadas em granito e previsão para ar-condicionado na sala e suíte',
    ],
    pilares: [
      {
        id: 'lazer',
        label: 'Lazer',
        itens: [
          'Piscinas adulto e infantil',
          'Prainha e solarium',
          'Salão de festas com varanda',
          'Churrasqueira',
          'Espaço gourmet com varanda/terraço',
          'Espaço kids e playground',
          'Sauna e descanso',
          'Espaço massagem, spa e ducha',
          'Academia',
        ],
      },
      {
        id: 'praticidade',
        label: 'Comodidades',
        itens: [],
        subgrupos: [
          {
            titulo: 'Inclusas no condomínio',
            itens: [
              'Bicicletário e bike wash',
              'Ferramentas compartilhadas',
              'Coworking',
              'Espaço beauty',
              'Espaço massagem',
              'Guarda-entregas',
              'App Novolar Conecta',
            ],
          },
          {
            titulo: 'Sob demanda',
            itens: ['Novomarket', 'Lavanderia'],
          },
        ],
      },
      {
        id: 'seguranca',
        label: 'Segurança & Sustentabilidade',
        itens: [
          'Portaria 24h com eclusa de veículos e pedestres',
          'Hall enclausurado, câmeras e fechadura eletromagnética',
          'Selo Sempre Verde',
          'Previsão de placas fotovoltaicas',
          'Iluminação em LED com sensor',
          'Sistema dual flux e dispositivos economizadores',
          'Previsão de medição individualizada de água e gás',
        ],
      },
      {
        id: 'acabamentos',
        label: 'Apartamento & Acabamentos',
        itens: [
          'Salas integradas',
          'Varandas em todas as unidades',
          'Porcelanato na sala, varanda, cozinha e banheiros',
          'Bancadas em granito',
          'Previsão para ar-condicionado na sala e suíte',
        ],
      },
    ],
    entorno: [
      { local: 'Academia em Forma', tempo: '1 min' },
      { local: 'Pit Stop Lanches', tempo: '1 min' },
      { local: 'Praça Sol Nascente', tempo: '1 min' },
      { local: 'Comércio Av. Abílio Machado', tempo: '2 min' },
      { local: 'Villefort Atacado e Varejo', tempo: '2 min' },
      { local: 'Arena 7 BH', tempo: '3 min' },
      { local: 'Colégio CEM', tempo: '3 min' },
      { local: 'Colégio Chromos', tempo: '3 min' },
      { local: 'Smart Fit', tempo: '4 min' },
      { local: 'Drogaria Araújo', tempo: '4 min' },
      { local: 'EPA Supermercados', tempo: '4 min' },
      { local: 'Mart Minas', tempo: '4 min' },
      { local: 'Topázio Mall', tempo: '4 min' },
      { local: 'Laboratório Hermes Pardini', tempo: '7 min' },
      { local: 'Parque Ursulina de Andrade', tempo: '9 min' },
      { local: 'Hospital Alberto Cavalcanti', tempo: '10 min' },
    ],
    whatsappMensagem:
      'Oi! Gostaria de receber as plantas e a tabela atualizada do Horizon (Serrano).',
    fluxoDireto: {
      modelo: 'Compra direta com a incorporadora',
      valorPadrao: 451315,
      valorMinimo: 451315,
      valorMaximo: 766440,
      passo: 2000,
      sinalPercentual: 5,
      sinalParcelas: 1,
      prazosMeses: [20],
      planoHibridoMensalPercentual: 21,
      planoHibridoAnualPercentual: 3,
      planoHibridoAnuaisMeses: [6, 12, 18],
      planoHibridoChavesPercentual: 65,
      inccSimuladoAnual: 0.05,
      tabelaReferencia: 'Tabela de referência',
      tabelaValidaAte: '2026-12-31',
      observacao:
        'Simulação comercial direta com a incorporadora (sem juros remuneratórios). O cenário de 5% a.a. de INCC é apenas ilustrativo (não é previsão de índice) e não inclui vaga opcional, ITBI ou escritura. Tabela de referência válida até 31/12/2026.',
    },
    galeria: [
      {
        url: '/images/lancamentos/horizon/piscina-vista.webp',
        alt: 'Piscina adulto com prainha e vista para área verde preservada no Horizon',
        width: 596,
        height: 476,
      },
      {
        url: '/images/lancamentos/horizon/espaco-gourmet.webp',
        alt: 'Espaço gourmet integrado à varanda e ao lazer do residencial Horizon no Serrano',
        width: 467,
        height: 242,
      },
      {
        url: '/images/lancamentos/horizon/churrasqueira.webp',
        alt: 'Churrasqueira com área de convivência no lazer do Horizon',
        width: 466,
        height: 242,
      },
      {
        url: '/images/lancamentos/horizon/living-integrado.webp',
        alt: 'Salas de estar e jantar integradas à varanda e cozinha no Horizon',
        width: 596,
        height: 440,
      },
      {
        url: '/images/lancamentos/horizon/varanda.webp',
        alt: 'Varanda integrada à sala de estar dos apartamentos do Horizon',
        width: 595,
        height: 490,
      },
      {
        url: '/images/lancamentos/horizon/suite.webp',
        alt: 'Suíte decorada do residencial Horizon no bairro Serrano',
        width: 596,
        height: 356,
      },
      {
        url: '/images/lancamentos/horizon/quarto.webp',
        alt: 'Segundo quarto com layout versátil no apartamento decorado do Horizon',
        width: 592,
        height: 594,
      },
      {
        url: '/images/lancamentos/horizon/fitness.webp',
        alt: 'Academia equipada e climatizada com vista livre no Horizon',
        width: 596,
        height: 238,
      },
      {
        url: '/images/lancamentos/horizon/sauna-descanso.webp',
        alt: 'Sauna com área de descanso no pavimento de lazer do Horizon',
        width: 596,
        height: 381,
      },
      {
        url: '/images/lancamentos/horizon/espaco-massagem.webp',
        alt: 'Espaço massagem entregue equipado no residencial Horizon',
        width: 524,
        height: 366,
      },
      {
        url: '/images/lancamentos/horizon/playground.webp',
        alt: 'Playground externo integrado ao lazer do Horizon',
        width: 595,
        height: 244,
      },
      {
        url: '/images/lancamentos/horizon/espaco-kids.webp',
        alt: 'Espaço kids montado e mobiliado no Horizon',
        width: 524,
        height: 286,
      },
      {
        url: '/images/lancamentos/horizon/coworking.webp',
        alt: 'Coworking compartilhado entregue mobiliado no Horizon',
        width: 550,
        height: 407,
      },
      {
        url: '/images/lancamentos/horizon/espaco-beauty.webp',
        alt: 'Espaço beauty exclusivo para os moradores do Horizon',
        width: 596,
        height: 382,
      },
      {
        url: '/images/lancamentos/horizon/bicicletario.webp',
        alt: 'Bicicletário organizado nas áreas comuns do Horizon',
        width: 575,
        height: 243,
      },
      {
        url: '/images/lancamentos/horizon/bike-wash.webp',
        alt: 'Espaço bike wash para manutenção e lavagem de bicicletas no Horizon',
        width: 481,
        height: 464,
      },
      {
        url: '/images/lancamentos/horizon/ferramentas-compartilhadas.webp',
        alt: 'Oficina de ferramentas compartilhadas do condomínio Horizon',
        width: 596,
        height: 422,
      },
      {
        url: '/images/lancamentos/horizon/lavanderia.webp',
        alt: 'Lavanderia compartilhada instalada no Horizon',
        width: 450,
        height: 397,
      },
      {
        url: '/images/lancamentos/horizon/portaria-fachada.webp',
        alt: 'Portaria 24 horas com acesso de pedestres e paisagismo no Horizon',
        width: 596,
        height: 436,
      },
      {
        url: '/images/lancamentos/horizon/lazer-perspectiva.webp',
        alt: 'Perspectiva aérea da área de lazer do Horizon junto à Área de Preservação Permanente',
        width: 596,
        height: 436,
      },
      {
        url: '/images/lancamentos/horizon/implantacao.webp',
        alt: 'Implantação do residencial Horizon na Rua Imperial, 250',
        width: 584,
        height: 737,
      },
    ],
    plantas: [
      {
        id: 'horizon-tipo-54-08',
        titulo: 'Tipo 54,11 m²',
        categoria: '2 Quartos',
        metragem: '54,11 m²',
        quartos: '2 quartos com suíte e varanda',
        banhos: '2 banhos',
        unidades: 'Final 08',
        destaque: 'Varanda e salas integradas',
        imagem: '/images/lancamentos/horizon/planta-tipo-54m2-08.webp',
        width: 409,
        height: 324,
        alt: 'Planta humanizada do apartamento Tipo 54,11 m² (2 quartos com suíte e varanda, Final 08) do Horizon',
      },
      {
        id: 'horizon-tipo-54-03',
        titulo: 'Tipo 54,29 m²',
        categoria: '2 Quartos',
        metragem: '54,29 m²',
        quartos: '2 quartos com suíte e varanda',
        banhos: '2 banhos',
        unidades: 'Final 03',
        destaque: 'Suíte reservada e varanda',
        imagem: '/images/lancamentos/horizon/planta-tipo-54m2-03.webp',
        width: 409,
        height: 456,
        alt: 'Planta humanizada do apartamento Tipo 54,29 m² (2 quartos com suíte e varanda, Final 03) do Horizon',
      },
      {
        id: 'horizon-tipo-56-05',
        titulo: 'Tipo 56,89 m²',
        categoria: '2 Quartos',
        metragem: '56,89 m²',
        quartos: '2 quartos com suíte e varanda',
        banhos: '2 banhos',
        unidades: 'Final 05',
        destaque: 'Salas amplas integradas à varanda',
        imagem: '/images/lancamentos/horizon/planta-tipo-56m2.webp',
        width: 540,
        height: 381,
        alt: 'Planta humanizada do apartamento Tipo 56,89 m² (2 quartos com suíte e varanda, Final 05) do Horizon',
      },
      {
        id: 'horizon-garden-52-106',
        titulo: 'Garden 52,36 m²',
        categoria: '1 Quarto Garden',
        metragem: '52,36 m²',
        quartos: '1 quarto com área privativa',
        banhos: '1 banho',
        unidades: 'Unidade 106',
        destaque: 'Área privativa descoberta integrada',
        imagem: '/images/lancamentos/horizon/planta-garden-52m2.webp',
        width: 409,
        height: 324,
        alt: 'Planta humanizada do apartamento Garden 52,36 m² (1 quarto com área privativa, Unidade 106) do Horizon',
      },
      {
        id: 'horizon-garden-76-103',
        titulo: 'Garden 76,10 m²',
        categoria: '2 Quartos Garden',
        metragem: '76,10 m²',
        quartos: '2 quartos com suíte e área privativa',
        banhos: '2 banhos',
        unidades: 'Unidade 103',
        destaque: 'Duas áreas privativas descobertas',
        imagem: '/images/lancamentos/horizon/planta-garden-76m2.webp',
        width: 409,
        height: 559,
        alt: 'Planta humanizada do apartamento Garden 76,10 m² (2 quartos com suíte e área privativa, Unidade 103) do Horizon',
      },
      {
        id: 'horizon-garden-83-108',
        titulo: 'Garden 83,34 m²',
        categoria: '2 Quartos Garden',
        metragem: '83,34 m²',
        quartos: '2 quartos com suíte e varanda',
        banhos: '2 banhos',
        unidades: 'Unidade 108',
        destaque: 'Ampla área privativa em L com varanda',
        imagem: '/images/lancamentos/horizon/planta-garden-83m2.webp',
        width: 476,
        height: 458,
        alt: 'Planta humanizada do apartamento Garden 83,34 m² (2 quartos com suíte e varanda, Unidade 108) do Horizon',
      },
    ],
    published: true,
    order: 3,
  },
  {
    slug: 'brumadinho-165',
    nome: 'Brumadinho 165',
    tagline: 'Studios compactos a preço de custo, direto com a incorporadora no Prado.',
    bairro: 'Prado',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: 'Rua Brumadinho, 165, esquina com Rua Chapecó',
    estrutura:
      '31 studios exclusivos · 28,11 a 43,20 m² · 1º ao 4º (4/andar), 5º andar (3 maiores) e 6º ao 9º (3/andar) · Elevador · Rooftop com lazer e academia · Condomínio econômico',
    badge: 'Pré-lançamento',
    secondaryBadge: 'Investidores',
    tags: [
      'Pré-lançamento',
      'Studio 28 a 43 m²',
      'Preço de custo',
      'Rooftop com academia',
      'Prado',
    ],
    quartos: 'Studios compactos',
    metragem: '28,11 a 43,20 m²',
    tipologias: 'Studio (5 layouts ilustrativos)',
    vagas: '15 carro (1 PNE) e 16 moto (opcionais)',
    precoAPartirDe: 312000,
    precoObservacao: 'Tabela BMO Participações, sujeita a alteração',
    objetivosElegiveis: ['Investir'],
    financiamentoResidencial: false,
    disponibilidade: {
      disponiveis: 12,
      total: 31,
      vendidas: 10,
      reservadas: 3,
      permuta: 6,
      referencia: 'Tabela BMO Participações',
    },
    // TODO: Confirmar data-base da previsão de entrega ("30 meses para chaves" ainda sem confirmação oficial). Não publicar no site até confirmação.
    // TODO: Quando aprovadas para divulgação, adicionar as duas imagens de implantação em .webp (pavimentos 1–4 e 5–9) em apps/web-seo/public/images/lancamentos/brumadinho-165/ e preencher `plantasImplantacao`.
    // TODO: Confirmar o mapeamento exato de orientação solar por final nas plantas baixas (1º–9º) antes de exibir por número de final.
    tipologiasPorPavimento: [
      {
        pavimento: '1º ao 4º pavimento',
        resumo: '4 unidades por andar',
        metragens: '28,11 · 28,62 · 28,73 · 32,91 m²',
      },
      {
        pavimento: '5º pavimento · Destaque',
        resumo: '3 unidades maiores por andar',
        metragens: '35,91 · 37,51 · 43,20 m²',
        destaque: true,
      },
      {
        pavimento: '6º ao 9º pavimento',
        resumo: '3 unidades por andar',
        metragens: '28,17 · 28,24 · 28,57 m²',
      },
    ],
    orientacaoSolarResumo:
      'As plantas oferecem opções com sol da manhã, sol na maior parte do dia ou luz mais suave conforme o final escolhido. Confirme a posição solar exata da unidade de interesse no WhatsApp.',
    resumo:
      'Empreendimento boutique em esquina estratégica do Prado (Rua Brumadinho, 165 com Rua Chapecó), a 3,9 km da Praça Sete. Reúne 31 studios de 28,11 a 43,20 m² em 5 variações ilustrativas de layout, com rooftop de convivência, academia, espaço gourmet e lavanderia compartilhada, elevador e condomínio econômico. Comercializado em pré-lançamento a preço de custo, direto com a incorporadora, com unidades a partir de R$ 312.000 (unidade 401, 28,11 m², tabela BMO Participações).',
    corCapa: 'moss',
    imagem: '/images/lancamentos/brumadinho-165/cover.webp',
    imagemWidth: 800,
    imagemHeight: 1047,
    imagemAlt:
      'Fachada contemporânea do Brumadinho 165 na esquina da Rua Brumadinho com Rua Chapecó, no Prado, Belo Horizonte',
    diferenciais: [
      'Unidades a partir de R$ 312.000 (unidade 401, 28,11 m² · Tabela BMO Participações, sujeita a alteração), em compra direta com a incorporadora',
      '31 studios exclusivos de 28,11 a 43,20 m², com unidades maiores em destaque no 5º pavimento (35,91 / 37,51 / 43,20 m²)',
      'Rooftop de convivência e lazer ao ar livre com academia, espaço gourmet com bancada e churrasqueira, lavanderia compartilhada e sanitários comuns',
      'Elevador, escada enclausurada e condomínio econômico pela escala enxuta do edifício em lote de esquina',
      '15 vagas de carro (incluindo 1 PNE) e 16 vagas de moto opcionais, vendidas separadamente',
      'A 3,9 km da Praça Sete, cercado por Av. Francisco Sá, Av. Amazonas e Av. do Contorno, junto ao polo hospitalar Mater Dei, Felício Rocho e Maternidade Odete Valadares',
    ],
    pilares: [
      {
        id: 'lazer',
        label: 'Rooftop & Lazer',
        itens: [
          'Rooftop de convivência ao ar livre com mesas, guarda-sóis e paisagismo',
          'Academia no rooftop equipada na perspectiva 3D',
          'Espaço gourmet com bancada em L, pia de apoio e nicho de churrasqueira',
          'Lavanderia compartilhada de apoio no pavimento de lazer',
          'Dois sanitários comuns no rooftop',
          'Vista urbana aberta do bairro Prado',
        ],
      },
      {
        id: 'praticidade',
        label: 'Estrutura & Vagas',
        itens: [],
        subgrupos: [
          {
            titulo: 'Escala e circulação',
            itens: [
              '31 unidades residenciais exclusivas (12 de 31 disponíveis na tabela atual)',
              'Área privativa entre 28,11 m² e 43,20 m²',
              '1º ao 4º pavimento: 4 unidades/andar (28,11 / 28,73 / 28,62 / 32,91 m²)',
              '5º pavimento em destaque: 3 unidades maiores (35,91 / 37,51 / 43,20 m²)',
              '6º ao 9º pavimento: 3 unidades/andar (28,24 / 28,17 / 28,57 m²)',
              'Elevador e escada enclausurada',
              'Condomínio econômico pela estrutura enxuta',
            ],
          },
          {
            titulo: 'Vagas opcionais e comercialização',
            itens: [
              '15 vagas de carro (incluindo 1 PNE), vendidas à parte',
              '16 vagas de moto, vendidas à parte',
              'Sinal de 20% ou 30%, com R$ 5.000 de ato via Pix abatido do sinal',
              'Saldo do sinal em até 3 parcelas (5% de desconto para sinal à vista ampliado)',
              'Saldo remanescente em planos de até 40 meses ou opção de 12 parcelas fixas sem correção',
              'Correção anual pelo INCC até as chaves e, após, IPCA + 1% ao ano',
            ],
          },
        ],
      },
      {
        id: 'acabamentos',
        label: 'Design & Entrega',
        itens: [
          'Aproveitamento inteligente com zonas de dormir, estar/home office, refeições, kitchenette e banho',
          'Plantas integradas em conceito aberto pensadas para rotina urbana ou locação',
          'Torre contemporânea de esquina com faixas horizontais de iluminação natural',
          'Plantas e perspectivas 3D ilustrativas sujeitas ao projeto e memorial descritivo',
          'Transparência na entrega: acabamentos internos e mobiliário não inclusos no valor base',
        ],
      },
      {
        id: 'uso',
        label: 'Perfis de Uso',
        itens: [
          'Moradia individual prática a 3,9 km da Praça Sete',
          'Locação tradicional (long-stay) estimada entre R$ 2.200 e R$ 2.500/mês conforme vaga',
          'Demanda qualificada de saúde e trabalho temporário (Mater Dei, Felício Rocho e Odete Valadares)',
          'Hospedagem de curta duração (short-stay) condicionada à convenção condominial e regras municipais',
        ],
      },
    ],
    entorno: [
      { local: 'Praça Sete', tempo: '3,9 km' },
      { local: 'Av. Francisco Sá', tempo: 'Acesso imediato' },
      { local: 'Av. Amazonas', tempo: 'Acesso facilitado' },
      { local: 'Av. do Contorno', tempo: 'Acesso facilitado' },
      { local: 'Hospital Mater Dei (Contorno)', tempo: 'Região hospitalar' },
      { local: 'Hospital Felício Rocho', tempo: 'Região hospitalar' },
      { local: 'Maternidade Odete Valadares', tempo: 'Av. do Contorno, 9330' },
      { local: 'Colégio Pio XII', tempo: 'Entorno próximo' },
      { local: 'VerdeMar', tempo: 'Entorno próximo' },
    ],
    condicoesEspeciais: [
      'A partir de R$ 312.000 (unidade 401, 28,11 m² · Tabela BMO Participações, sujeita a alteração)',
      'Sinal de 20% ou 30%, com ato de R$ 5.000 via Pix abatido do sinal e saldo do sinal em até 3 parcelas',
      'Planos de saldo em até 40 meses, com opção de 12 parcelas fixas sem correção; desconto de 5% para sinal à vista ampliado',
      'Correção anual pelo INCC até as chaves e, após as chaves, IPCA + 1% ao ano',
      '15 vagas de carro (incluindo 1 PNE) e 16 vagas de moto opcionais, vendidas à parte',
    ],
    plantasObservacao:
      'Plantas e mobiliário ilustrativos (acabamentos e móveis não inclusos). Metragens privativas entre 28,11 m² e 43,20 m², com unidades maiores no 5º pavimento. Tabela BMO Participações, sujeita a alteração.',
    fluxoDireto: {
      modelo: 'Compra direta com a incorporadora',
      valorPadrao: 312000,
      valorMinimo: 312000,
      valorMaximo: 480000,
      passo: 2000,
      sinalPercentual: 30,
      sinalParcelas: 3,
      prazosMeses: [36, 40],
      planoHibridoMensalPercentual: 40,
      planoHibridoAnualPercentual: 10,
      planoHibridoAnuaisMeses: [12, 24],
      planoHibridoChavesPercentual: 10,
      inccSimuladoAnual: 0.05,
      tabelaReferencia: 'Tabela BMO Participações',
      tabelaValidaAte: '2027-12-31',
      observacao:
        'Compra direta com a incorporadora (Tabela BMO Participações, sujeita a alteração). Sinal de 20% ou 30%, ato de R$ 5.000 via Pix abatido do sinal, saldo do sinal em até 3 parcelas e planos de saldo em até 40 meses (com opção de 12 parcelas fixas sem correção). Correção anual pelo INCC até as chaves e, após, IPCA + 1% ao ano.',
      whatsappFechamento:
        'Gostaria de conferir a tabela oficial de pré-lançamento a preço de custo.',
    },
    potencialLocacao: {
      longaDuracao: [
        {
          configuracao: 'Studio sem vaga',
          mensalBruto: 2200,
          anualBruto: 26400,
          detalhe: 'Referência comercial bruta',
        },
        {
          configuracao: 'Studio + vaga de moto',
          mensalBruto: 2350,
          anualBruto: 28200,
          detalhe: '+R$ 150/mês pela vaga',
        },
        {
          configuracao: 'Studio + vaga de carro',
          mensalBruto: 2500,
          anualBruto: 30000,
          detalhe: '+R$ 300/mês pela vaga',
        },
      ],
      curtaDuracao: {
        fonteMercado: 'BNBCalc / Airbtics (12 meses até set/2026 · Belo Horizonte)',
        anunciosAtivosBh: 2811,
        crescimentoOfertaAnualPct: 19,
        diariaMediaBh: 344,
        ocupacaoBaseBhPct: 37,
        valorReferenciaPadrao: 319000,
        valoresReferenciaOpcoes: [312000, 319000, 340000],
        diariasOpcoes: [290, 344, 390],
        ocupacoesOpcoesPct: [37, 50, 56, 65],
        ocupacaoPadraoPct: 56,
        opexPadraoPct: 30,
        diasPorMes: 30.4,
      },
      avisoConformidade:
        'Simulação comercial indicativa (pré-IR) — não representa garantia de rentabilidade. Não inclui mobília, acabamentos, ITBI, escritura, taxas extras de condomínio ou CapEx. A operação em curta duração (short-stay) depende de previsão expressa na convenção condominial e legislação municipal (jurisprudência STJ 2026).',
    },
    comparativoMercado: [
      {
        nome: 'Brumadinho 165',
        bairro: 'Prado',
        areaReferencia: '28,11 m² (unid. 401)',
        precoMetroQuadrado: 'A partir de R$ 312.000',
        detalhe: 'Pré-lançamento a preço de custo (sem vaga)',
        destaque: true,
      },
      {
        nome: 'Aldea Barroca',
        bairro: 'Barroca',
        areaReferencia: '25,28 m²',
        precoMetroQuadrado: 'R$ 14.760/m²',
        detalhe: 'Unid. 502 · R$ 373.143 (+38,9% vs. ref.)',
      },
      {
        nome: 'Studios 150',
        bairro: 'Prado',
        areaReferencia: '36,00 m² (+1 vaga)',
        precoMetroQuadrado: 'R$ 19.139 a R$ 22.194/m²',
        detalhe: 'R$ 689 mil a R$ 799 mil (+80% a +109%)',
      },
      {
        nome: 'Brisa Diamond',
        bairro: 'Santo Agostinho',
        areaReferencia: '29,72 m²',
        precoMetroQuadrado: 'R$ 21.596/m²',
        detalhe: 'Unid. 101 · R$ 641.830 (+103,2%)',
      },
    ],
    comparativoObservacao:
      'Levantamento de referência de mercado (2026). Os empreendimentos diferem em microlocalização, área privativa, padrão de acabamento e inclusão de vaga de garagem (o Studios 150 inclui 1 vaga; o Brumadinho 165 tem vagas opcionais à parte).',
    contextoBairro: {
      titulo: 'Por que o Prado sustenta demanda real',
      fonte: 'PBH / IBGE (Censo 2022) · MINDATA (set/2026) · Belotur',
      indicadores: [
        { valor: '12.922', rotulo: 'Moradores no Prado (5.600 domicílios)' },
        { valor: '80,9%', rotulo: 'Domicílios em apartamentos' },
        { valor: '5.289', rotulo: 'Empresas ativas no bairro' },
        { valor: '137', rotulo: 'Serviços de consultas médicas' },
      ],
      resumoDemanda:
        'Com densidade de 8.127 hab./km², renda média de responsáveis de R$ 8.130 e o calendário de +2.500 eventos licenciados no 1º sem/2026 em BH (21,24% dos visitantes a negócios), o Prado combina moradia prática com demanda contínua ligada à saúde e serviços.',
      perfisDemanda: {
        titulo: 'Quem procura este studio',
        nota: 'Demanda potencial mapeada no estudo de novembro de 2026, ainda a validar com hospitais, empresas e operadoras da região.',
        itens: [
          'Acompanhantes de pacientes e profissionais de saúde em período de trabalho ou formação.',
          'Profissionais temporários e equipes em contratos curtos.',
          'Moradores individuais e pessoas em transição residencial.',
        ],
      },
    },
    avisosLegais: [
      'Material informativo e analítico: não constitui garantia de rentabilidade, laudo de avaliação ou aprovação de financiamento.',
      'Plantas e perspectiva 3D do rooftop são ilustrativas e sujeitas ao projeto executivo e memorial descritivo; acabamentos internos, mobiliário e vagas de garagem não estão inclusos no valor base.',
      '15 vagas de carro (incluindo 1 PNE) e 16 vagas de moto opcionais, conforme tabela BMO Participações.',
    ],
    whatsappMensagem:
      'Oi! Gostaria de receber a tabela de pré-lançamento a preço de custo e condições do Brumadinho 165 (Prado).',
    galeria: [
      {
        url: '/images/lancamentos/brumadinho-165/cover.webp',
        alt: 'Perspectiva da fachada do Brumadinho 165 na esquina da Rua Brumadinho com Rua Chapecó, no Prado',
        width: 1400,
        height: 1833,
      },
      {
        url: '/images/lancamentos/brumadinho-165/rooftop-convivencia.webp',
        alt: 'Rooftop de convivência ao entardecer com mesas, guarda-sol e vista urbana no Brumadinho 165',
        width: 1526,
        height: 674,
      },
      {
        url: '/images/lancamentos/brumadinho-165/rooftop-perspectiva-3d.webp',
        alt: 'Perspectiva 3D do rooftop de convivência e lazer com academia, espaço gourmet e lavanderia compartilhada no Brumadinho 165',
        width: 1600,
        height: 897,
      },
      {
        url: '/images/lancamentos/brumadinho-165/localizacao-prado.webp',
        alt: 'Mapa aéreo da localização estratégica do Brumadinho 165 no Prado, próximo ao Hospital Mater Dei, Hospital Felício Rocho, Colégio Pio XII, VerdeMar, Av. Francisco Sá, Av. do Contorno e Av. Amazonas',
        width: 1600,
        height: 1139,
      },
    ],
    plantas: [
      {
        id: 'brumadinho-layout-01',
        titulo: 'Layout 01',
        categoria: 'Studios',
        metragem: '28,11 a 43,20 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        destaque:
          'Planta compacta com nicho reservado de cama, cozinha linear com bancada e canto de estar/trabalho',
        imagem: '/images/lancamentos/brumadinho-165/layout-01.webp',
        width: 340,
        height: 400,
        alt: 'Planta humanizada Layout 01 do studio do Brumadinho 165',
      },
      {
        id: 'brumadinho-layout-02',
        titulo: 'Layout 02',
        categoria: 'Studios',
        metragem: '28,11 a 43,20 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        destaque:
          'Planta longitudinal contínua integrando dormir, estar, home office e cozinha em linha',
        imagem: '/images/lancamentos/brumadinho-165/layout-02.webp',
        width: 635,
        height: 282,
        alt: 'Planta humanizada Layout 02 do studio do Brumadinho 165',
      },
      {
        id: 'brumadinho-layout-03',
        titulo: 'Layout 03',
        categoria: 'Studios',
        metragem: '28,11 a 43,20 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        destaque:
          'Planta em L com cozinha e circulação em ala independente da área de estar e dormir',
        imagem: '/images/lancamentos/brumadinho-165/layout-03.webp',
        width: 340,
        height: 475,
        alt: 'Planta humanizada Layout 03 do studio do Brumadinho 165',
      },
      {
        id: 'brumadinho-layout-04',
        titulo: 'Layout 04',
        categoria: 'Studios',
        metragem: '28,11 a 43,20 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        destaque:
          'Conceito aberto amplo com divisória de TV, mesa de jantar, sofá em L e estação de estudo',
        imagem: '/images/lancamentos/brumadinho-165/layout-04.webp',
        width: 1175,
        height: 885,
        alt: 'Planta humanizada Layout 04 do studio do Brumadinho 165',
      },
      {
        id: 'brumadinho-layout-05',
        titulo: 'Layout 05',
        categoria: 'Studios',
        metragem: '28,11 a 43,20 m²',
        quartos: 'Studio',
        banhos: '1 banho',
        destaque:
          'Planta vertical integrada com divisória central de jantar, cozinha lateral e área de estar/estudo',
        imagem: '/images/lancamentos/brumadinho-165/layout-05.webp',
        width: 385,
        height: 447,
        alt: 'Planta humanizada Layout 05 do studio do Brumadinho 165',
      },
    ],
    published: true,
    order: 4,
  },
];

export const QUICK_NEIGHBORHOODS: string[] = ['Estoril', 'Prado', 'Santa Efigênia', 'Serrano'];

export const OBJETIVO_OPTIONS = ['Sair do aluguel', 'Dar um upgrade', 'Investir'] as const;

export type ObjetivoOption = (typeof OBJETIVO_OPTIONS)[number];

const OBJETIVO_MIN_SCORE: Record<ObjetivoOption, number> = {
  'Sair do aluguel': 3,
  'Dar um upgrade': 5,
  Investir: 6,
};

export function normalizeObjetivoFilter(
  objetivo: string | null | undefined,
): ObjetivoOption | null {
  const normalized = normalizeSearchText(objetivo ?? '');
  if (!normalized) {
    return null;
  }
  if (normalized.includes('aluguel')) {
    return 'Sair do aluguel';
  }
  if (normalized.includes('upgrade')) {
    return 'Dar um upgrade';
  }
  if (normalized.includes('investir')) {
    return 'Investir';
  }
  return null;
}

export function getObjetivoMinScore(objetivo: string | null | undefined): number {
  const resolved = normalizeObjetivoFilter(objetivo);
  return resolved ? OBJETIVO_MIN_SCORE[resolved] : 0;
}

export function scoreLancamentoForObjetivo(
  item: LancamentoListSummary,
  objetivo: string | null | undefined,
): number {
  const resolvedObjetivo = normalizeObjetivoFilter(objetivo);
  if (!resolvedObjetivo) {
    return 0;
  }

  if (
    item.objetivosElegiveis !== undefined &&
    !item.objetivosElegiveis.includes(resolvedObjetivo)
  ) {
    return 0;
  }

  const availableTipologias = resolveItemAvailableTipologias(item);
  const haystack = normalizeSearchText(
    [
      item.quartos,
      item.tipologias,
      item.resumo,
      item.bairro,
      ...item.tags,
      ...(item.condicoesEspeciais ?? []),
      ...item.diferenciais,
    ].join(' '),
  );

  let score = 0;

  if (resolvedObjetivo === 'Sair do aluguel') {
    if (item.financiamentoResidencial === false) {
      return 0;
    }
    if (item.objetivosElegiveis?.includes('Sair do aluguel')) {
      score += 2;
    }
    if (item.financiamentoResidencial === true) {
      score += 2;
    }
    if (typeof item.entradaMinima === 'number' && item.entradaMinima > 0) {
      if (item.entradaMinima <= 25_000) score += 3;
      else if (item.entradaMinima <= 45_000) score += 2;
      else score += 1;
    }
    if (typeof item.precoAPartirDe === 'number' && item.precoAPartirDe > 0) {
      if (item.precoAPartirDe <= 460_000) score += 2;
      else if (item.precoAPartirDe <= 520_000) score += 1;
    }
    const hasResidentialBedroom = availableTipologias
      ? availableTipologias.includes('1 quarto') || availableTipologias.includes('2 quartos')
      : haystack.includes('1 quarto') ||
        haystack.includes('2 quartos') ||
        /\b1\s*(?:e|a|ou)\s*\d+\s*quartos?\b/.test(haystack);
    if (hasResidentialBedroom) {
      score += 1;
    }
    return score;
  }

  if (resolvedObjetivo === 'Dar um upgrade') {
    const hasGardenOrCobertura = availableTipologias
      ? availableTipologias.includes('Garden') || availableTipologias.includes('Cobertura')
      : haystack.includes('cobertura') || haystack.includes('garden');
    if (hasGardenOrCobertura) score += 3;
    if (haystack.includes('suite')) score += 2;
    if (haystack.includes('2 vagas') || haystack.includes('lazer completo')) score += 2;
    if (haystack.includes('vista panoramica') || haystack.includes('varanda')) score += 1;
    return score;
  }

  if (resolvedObjetivo === 'Investir') {
    const hasCompactUnit = availableTipologias
      ? availableTipologias.includes('Studio') || availableTipologias.includes('1 quarto')
      : haystack.includes('studio') || haystack.includes('1 quarto');
    if (hasCompactUnit) score += 3;
    if (haystack.includes('coworking') || haystack.includes('novomarket')) score += 2;
    if (
      haystack.includes('preco de custo') ||
      haystack.includes('locacao') ||
      haystack.includes('short-stay')
    ) {
      score += 2;
    }
    if (
      haystack.includes('santa efigenia') ||
      haystack.includes('estoril') ||
      haystack.includes('prado')
    ) {
      score += 2;
    }
    if (haystack.includes('edge') || haystack.includes('patrimar')) score += 1;
    return score;
  }

  return 0;
}

export function matchesLancamentoForObjetivo(
  item: LancamentoListSummary,
  objetivo: string | null | undefined,
): boolean {
  const resolved = normalizeObjetivoFilter(objetivo);
  if (!resolved) {
    return true;
  }
  if (item.objetivosElegiveis !== undefined && !item.objetivosElegiveis.includes(resolved)) {
    return false;
  }
  return scoreLancamentoForObjetivo(item, resolved) >= OBJETIVO_MIN_SCORE[resolved];
}

export function rankLancamentosByObjetivo<T extends LancamentoListSummary>(
  items: readonly T[],
  objetivo: string | null | undefined,
): T[] {
  const normalizedObjetivo = normalizeSearchText(objetivo ?? '');
  if (!normalizedObjetivo) {
    return [...items];
  }

  return [...items]
    .map((item, index) => ({
      item,
      index,
      score: scoreLancamentoForObjetivo(item, normalizedObjetivo),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}

export type PriceTierFilter = 'all' | 'ate-350k' | 'ate-500k' | '350k-500k' | 'acima-500k';

export interface PriceTierOption {
  readonly value: PriceTierFilter;
  readonly label: string;
}

export const PRICE_TIER_OPTIONS: readonly PriceTierOption[] = [
  { value: 'all', label: 'Qualquer valor' },
  { value: 'ate-350k', label: 'Até R$ 350 mil' },
  { value: 'ate-500k', label: 'Até R$ 500 mil' },
  { value: '350k-500k', label: 'R$ 350 mil a R$ 500 mil' },
  { value: 'acima-500k', label: 'Acima de R$ 500 mil' },
] as const;

export type LaunchSortOrder =
  'relevancia' | 'menor-preco' | 'maior-preco' | 'entrega' | 'maior-metragem';

export interface LaunchSortOption {
  readonly value: LaunchSortOrder;
  readonly label: string;
}

export const LAUNCH_SORT_OPTIONS: readonly LaunchSortOption[] = [
  { value: 'relevancia', label: 'Relevância' },
  { value: 'menor-preco', label: 'Menor preço' },
  { value: 'maior-preco', label: 'Maior preço' },
  { value: 'entrega', label: 'Entrega mais próxima' },
  { value: 'maior-metragem', label: 'Maior metragem' },
] as const;

const PRICE_TIER_BY_KEY = new Map<string, PriceTierFilter>();
for (const option of PRICE_TIER_OPTIONS) {
  PRICE_TIER_BY_KEY.set(normalizeSearchText(option.value), option.value);
  PRICE_TIER_BY_KEY.set(normalizeSearchText(option.label), option.value);
}

const SORT_ORDER_BY_KEY = new Map<string, LaunchSortOrder>();
for (const option of LAUNCH_SORT_OPTIONS) {
  SORT_ORDER_BY_KEY.set(normalizeSearchText(option.value), option.value);
  SORT_ORDER_BY_KEY.set(normalizeSearchText(option.label), option.value);
}

export function normalizePriceTierFilter(raw: string | null | undefined): PriceTierFilter {
  const normalized = normalizeSearchText(raw ?? '');
  if (!normalized || normalized === 'todos' || normalized === 'todas') {
    return 'all';
  }
  return PRICE_TIER_BY_KEY.get(normalized) ?? 'all';
}

export function getPriceTierLabel(tier: PriceTierFilter): string {
  return PRICE_TIER_OPTIONS.find((option) => option.value === tier)?.label ?? 'Qualquer valor';
}

export function normalizeLaunchSortOrder(raw: string | null | undefined): LaunchSortOrder {
  const normalized = normalizeSearchText(raw ?? '');
  if (!normalized) {
    return 'relevancia';
  }
  return SORT_ORDER_BY_KEY.get(normalized) ?? 'relevancia';
}

export function getLaunchSortLabel(order: LaunchSortOrder): string {
  return LAUNCH_SORT_OPTIONS.find((option) => option.value === order)?.label ?? 'Relevância';
}

export function matchesPriceTier(
  item: Pick<Lancamento, 'precoAPartirDe'>,
  priceTier: PriceTierFilter | string | null | undefined,
): boolean {
  const resolved = normalizePriceTierFilter(priceTier);
  if (resolved === 'all') {
    return true;
  }
  const price = item.precoAPartirDe;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    return false;
  }
  switch (resolved) {
    case 'ate-350k':
      return price <= 350_000;
    case 'ate-500k':
      return price <= 500_000;
    case '350k-500k':
      return price >= 350_000 && price <= 500_000;
    case 'acima-500k':
      return price > 500_000;
  }
}

const PT_MONTH_TO_NUMBER: Record<string, number> = {
  jan: 1,
  janeiro: 1,
  fev: 2,
  fevereiro: 2,
  mar: 3,
  marco: 3,
  abr: 4,
  abril: 4,
  mai: 5,
  maio: 5,
  jun: 6,
  junho: 6,
  jul: 7,
  julho: 7,
  ago: 8,
  agosto: 8,
  set: 9,
  setembro: 9,
  out: 10,
  outubro: 10,
  nov: 11,
  novembro: 11,
  dez: 12,
  dezembro: 12,
};

/**
 * Parses Brazilian Portuguese delivery strings (e.g. "abril/2028", "Março/2030", "04/2028")
 * into a comparable numeric month index (`year * 12 + month`), or `null` when missing/unparseable.
 */
export function parseDeliveryDateSortKey(entrega: string | undefined | null): number | null {
  const normalized = normalizeSearchText(entrega ?? '');
  if (!normalized) {
    return null;
  }

  const namedMatch = normalized.match(/\b([a-z]+)\s*(?:\/|\s+de\s+|\s+|-)\s*(\d{4})\b/);
  if (namedMatch) {
    const month = PT_MONTH_TO_NUMBER[namedMatch[1]];
    const year = Number(namedMatch[2]);
    if (month && Number.isFinite(year)) {
      return year * 12 + month;
    }
  }

  const numericMatch = normalized.match(/\b(\d{1,2})\s*\/\s*(\d{4})\b/);
  if (numericMatch) {
    const month = Number(numericMatch[1]);
    const year = Number(numericMatch[2]);
    if (month >= 1 && month <= 12 && Number.isFinite(year)) {
      return year * 12 + month;
    }
  }

  const yearOnlyMatch = normalized.match(/\b(20\d{2})\b/);
  if (yearOnlyMatch) {
    return Number(yearOnlyMatch[1]) * 12 + 12;
  }

  return null;
}

/**
 * Parses numeric area bounds in square meters from strings such as
 * `"49,38 a 103,54 m²"` or `"28,11 a ~29 m²"`.
 */
export function parseAreaBoundsSqm(
  metragem: string | undefined | null,
): { readonly min: number; readonly max: number } | null {
  if (!metragem) {
    return null;
  }
  const matches = metragem.match(/\d+(?:[.,]\d+)?/g);
  if (!matches || matches.length === 0) {
    return null;
  }
  const values = matches
    .map((token) => Number(token.replace(',', '.')))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (values.length === 0) {
    return null;
  }
  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

function compareNullableNumbers(
  a: number | null,
  b: number | null,
  direction: 'asc' | 'desc',
): number {
  const aMissing = a === null || !Number.isFinite(a);
  const bMissing = b === null || !Number.isFinite(b);
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  return direction === 'asc' ? a - b : b - a;
}

export function sortLancamentos<T extends LancamentoListSummary>(
  items: readonly T[],
  sortBy: LaunchSortOrder | string | null | undefined,
): T[] {
  const resolved = normalizeLaunchSortOrder(sortBy);
  if (resolved === 'relevancia') {
    return [...items];
  }

  return [...items]
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      let diff = 0;
      if (resolved === 'menor-preco' || resolved === 'maior-preco') {
        const aPrice =
          typeof a.item.precoAPartirDe === 'number' && a.item.precoAPartirDe > 0
            ? a.item.precoAPartirDe
            : null;
        const bPrice =
          typeof b.item.precoAPartirDe === 'number' && b.item.precoAPartirDe > 0
            ? b.item.precoAPartirDe
            : null;
        diff = compareNullableNumbers(aPrice, bPrice, resolved === 'menor-preco' ? 'asc' : 'desc');
      } else if (resolved === 'entrega') {
        diff = compareNullableNumbers(
          parseDeliveryDateSortKey(a.item.entrega),
          parseDeliveryDateSortKey(b.item.entrega),
          'asc',
        );
      } else if (resolved === 'maior-metragem') {
        diff = compareNullableNumbers(
          parseAreaBoundsSqm(a.item.metragem)?.max ?? null,
          parseAreaBoundsSqm(b.item.metragem)?.max ?? null,
          'desc',
        );
      }
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map((entry) => entry.item);
}

export function filterLancamentos<T extends LancamentoListSummary = Lancamento>(
  query: string,
  activeFilter: string,
  items: readonly T[] = LANCAMENTOS as unknown as readonly T[],
  tipologiaFilter = 'Todas',
  objetivoFilter: string | null = null,
  bairroFilter = 'Todos',
  priceTier: PriceTierFilter | string | null = null,
  sortBy: LaunchSortOrder | string | null = null,
): T[] {
  const normalized = normalizeSearchText(query);
  const resolvedQueryTipologia = resolveKnownTipologia(query);
  const normalizedBairro = normalizeSearchText(bairroFilter).replace(/-/g, ' ');
  const resolvedObjetivo = normalizeObjetivoFilter(objetivoFilter);
  const resolvedPriceTier = normalizePriceTierFilter(priceTier);
  const resolvedSort = normalizeLaunchSortOrder(sortBy);

  const filtered = items.filter((item) => {
    const matchesFilter =
      activeFilter === 'Todos' ||
      normalizeSearchText(item.quartos).includes(normalizeSearchText(activeFilter)) ||
      item.tags.some((tag) => normalizeSearchText(tag) === normalizeSearchText(activeFilter));

    if (!matchesFilter) return false;

    if (normalizedBairro && normalizedBairro !== 'todos') {
      const itemBairro = normalizeSearchText(item.bairro).replace(/-/g, ' ');
      if (itemBairro !== normalizedBairro) {
        return false;
      }
    }

    const availableTipologias = resolveItemAvailableTipologias(item);
    const tipologiaHaystack = `${item.quartos} ${item.tipologias} ${item.resumo} ${item.tags.join(' ')}`;
    if (!matchesTipologiaFilter(tipologiaHaystack, tipologiaFilter, availableTipologias)) {
      return false;
    }

    if (resolvedObjetivo && !matchesLancamentoForObjetivo(item, resolvedObjetivo)) {
      return false;
    }

    if (!matchesPriceTier(item, resolvedPriceTier)) {
      return false;
    }

    if (!normalized) return true;

    if (resolvedQueryTipologia) {
      return matchesTipologiaFilter(tipologiaHaystack, resolvedQueryTipologia, availableTipologias);
    }

    const searchable = normalizeSearchText(
      [
        item.nome,
        item.construtora ?? '',
        item.bairro,
        item.cidade,
        item.quartos,
        item.tipologias,
        item.resumo,
        ...item.tags,
      ].join(' '),
    );

    return searchable.includes(normalized);
  });

  const ranked = rankLancamentosByObjetivo(filtered, resolvedObjetivo);
  return sortLancamentos(ranked, resolvedSort);
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const OBSERVACAO_VALIDITY_PATTERN = /v[áa]lida\s+at[ée]\s+(\d{2})\/(\d{2})\/(\d{4})/i;
const OBSERVACAO_TABLE_REF_PATTERN = /\b(Tabela\s+n[º°o]\s*[\w/-]+)/i;

export function getTodaySaoPauloIsoDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

export function isValidIsoCalendarDate(value: string | undefined | null): value is string {
  if (!value || !ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function formatIsoDatePtBr(isoDate: string): string {
  if (!isValidIsoCalendarDate(isoDate)) {
    return isoDate;
  }
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export function parseTableValidityFromObservacao(observacao: string | undefined | null): {
  tabelaReferencia?: string;
  tabelaValidaAte?: string;
} {
  if (!observacao) {
    return {};
  }
  const result: { tabelaReferencia?: string; tabelaValidaAte?: string } = {};
  const refMatch = OBSERVACAO_TABLE_REF_PATTERN.exec(observacao);
  if (refMatch?.[1]) {
    result.tabelaReferencia = refMatch[1].trim();
  }
  const dateMatch = OBSERVACAO_VALIDITY_PATTERN.exec(observacao);
  if (dateMatch) {
    const [, day, month, year] = dateMatch;
    const candidate = `${year}-${month}-${day}`;
    if (isValidIsoCalendarDate(candidate)) {
      result.tabelaValidaAte = candidate;
    }
  }
  return result;
}

export interface ExpiredTableInfo {
  readonly label: string;
  readonly validUntilIso: string;
  readonly formattedDate: string;
}

export function resolveExpiredTableInfo(
  item: Pick<Lancamento, 'fluxoDireto'> | null | undefined,
  now: Date = new Date(),
): ExpiredTableInfo | null {
  const fluxo = item?.fluxoDireto;
  if (!fluxo) {
    return null;
  }
  const fallback = parseTableValidityFromObservacao(fluxo.observacao);
  const validUntilIso = isValidIsoCalendarDate(fluxo.tabelaValidaAte)
    ? fluxo.tabelaValidaAte
    : fallback.tabelaValidaAte;
  if (!validUntilIso) {
    return null;
  }
  const todayIso = getTodaySaoPauloIsoDate(now);
  if (validUntilIso >= todayIso) {
    return null;
  }
  const label =
    fluxo.tabelaReferencia?.trim() || fallback.tabelaReferencia || 'Tabela de referência';
  return {
    label,
    validUntilIso,
    formattedDate: formatIsoDatePtBr(validUntilIso),
  };
}

export function buildExpiredTableWhatsAppMessage(
  item: Pick<Lancamento, 'nome' | 'bairro'>,
  expired: ExpiredTableInfo | null,
): string {
  return expired
    ? `Oi! Vi que a ${expired.label} do ${item.nome} (${item.bairro}) venceu em ${expired.formattedDate}. Gostaria de receber a tabela vigente atualizada.`
    : `Oi! Gostaria de receber a tabela vigente atualizada do ${item.nome} (${item.bairro}).`;
}
