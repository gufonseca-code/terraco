export interface BairroFaqItem {
  pergunta: string;
  resposta: string;
}

export interface BairroMedia {
  url: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
}

export interface BairroGuide {
  slug: string;
  nome: string;
  regiao: string;
  cidade: string;
  uf: string;
  tituloSeo: string;
  descricaoSeo: string;
  resumo: string;
  mobilidade: string;
  servicos: string;
  perfilImoveis: string;
  matchBairros: string[];
  nearbyBairros?: string[];
  media?: BairroMedia;
  faqs: BairroFaqItem[];
  published?: boolean;
  order?: number;
  updatedAt?: string | null;
}

export const BAIRROS_BH: readonly BairroGuide[] = [
  {
    slug: 'estoril',
    nome: 'Estoril',
    regiao: 'Região Oeste',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    tituloSeo: 'Lançamentos no Estoril, Belo Horizonte | Terraço',
    descricaoSeo:
      'Guia do bairro Estoril em Belo Horizonte: mobilidade pela Av. Barão Homem de Melo, proximidade ao Buritis e lançamentos de apartamentos novos.',
    resumo:
      'Bairro residencial tranquilo na Região Oeste de Belo Horizonte, em cota elevada com vista panorâmica para a cidade e acesso rápido ao Buritis e à Av. Barão Homem de Melo.',
    mobilidade:
      'Conexão direta pela Av. Barão Homem de Melo, com acesso rápido ao Anel Rodoviário, à Av. Raja Gabaglia e ao corredor do Buritis, facilitando o deslocamento para a Zona Sul e o Centro.',
    servicos:
      'Rotina bem atendida por supermercados, farmácias, padarias, escolas e academias no próprio bairro e no entorno imediato do Shopping Paragem e da Av. Professor Mário Werneck.',
    perfilImoveis:
      'Predomínio de condomínios residenciais contemporâneos de 1 e 2 quartos com suíte, incluindo plantas tipo, opções com área externa privativa e coberturas lineares voltadas para quem busca tranquilidade residencial perto do Buritis.',
    matchBairros: ['Estoril'],
    media: {
      url: '/images/lancamentos/prime-view/cover.webp',
      alt: 'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
      width: 1024,
      height: 614,
      caption: 'Prime View · Estoril',
    },
    published: true,
    order: 0,
    faqs: [
      {
        pergunta: 'Como é morar no bairro Estoril em Belo Horizonte?',
        resposta:
          'O Estoril combina ruas residenciais tranquilas com vista aberta para a cidade e a conveniência de estar colado ao Buritis. É procurado por casais e famílias que buscam condomínios modernos com boa circulação e menos trânsito interno.',
      },
      {
        pergunta: 'Quais são as principais vias de acesso do Estoril?',
        resposta:
          'O acesso principal se dá pela Av. Barão Homem de Melo, que liga o bairro ao Anel Rodoviário, à Av. Raja Gabaglia e às vias de acesso ao Buritis, Palmeiras e Nova Suíça.',
      },
      {
        pergunta: 'O Estoril fica próximo ao Buritis e a supermercados?',
        resposta:
          'Sim. O Estoril faz divisa imediata com o Buritis, ficando a poucos minutos de carro de supermercados, escolas, do Shopping Paragem e do polo gastronômico da Av. Professor Mário Werneck.',
      },
      {
        pergunta: 'Qual é o perfil dos imóveis novos no Estoril?',
        resposta:
          'Os empreendimentos recentes no Estoril priorizam apartamentos de 1 e 2 quartos com suíte, além de unidades Garden e coberturas lineares, geralmente em terrenos amplos com portaria 24h e área de lazer no próprio condomínio.',
      },
    ],
  },
  {
    slug: 'prado',
    nome: 'Prado',
    regiao: 'Região Oeste',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    tituloSeo: 'Lançamentos no Prado, Belo Horizonte | Terraço',
    descricaoSeo:
      'Guia do bairro Prado em Belo Horizonte: acesso facilitado ao Centro (3,9 km da Praça Sete), Av. Francisco Sá, Av. do Contorno, Av. Amazonas, hospitais e studios compactos.',
    resumo:
      'Bairro tradicional da Região Oeste de Belo Horizonte, a cerca de 3,9 km da Praça Sete, conhecido pela proximidade ao Centro e pela concentração de hospitais, escolas e comércio de rua.',
    mobilidade:
      'Ligação direta com a Av. Francisco Sá, Av. do Contorno e Av. Amazonas, o que encurta o trajeto diário até o Centro (3,9 km da Praça Sete) e conecta o bairro aos principais corredores de transporte da capital.',
    servicos:
      'Rotina bem servida pela proximidade ao Hospital Mater Dei (Contorno), Hospital Felício Rocho, Maternidade Odete Valadares, Colégio Pio XII e supermercado VerdeMar, somada a uma rede local ativa de comércio e clínicas médicas.',
    perfilImoveis:
      'Bairro majoritariamente vertical (80,9% dos domicílios em apartamentos) que mistura edifícios residenciais tradicionais com projetos compactos mais recentes — especialmente studios voltados para moradia prática e locação próxima ao Centro e à área hospitalar.',
    matchBairros: ['Prado'],
    media: {
      url: '/images/lancamentos/brumadinho-165/localizacao-prado.webp',
      alt: 'Vista aérea da localização do Brumadinho 165 no Prado, próximo ao Hospital Mater Dei, Hospital Felício Rocho, Colégio Pio XII, VerdeMar e Av. Amazonas',
      width: 1600,
      height: 1139,
      caption: 'Brumadinho 165 · Prado',
    },
    published: true,
    order: 1,
    faqs: [
      {
        pergunta: 'Como é o acesso do bairro Prado ao Centro de Belo Horizonte?',
        resposta:
          'O Prado fica a cerca de 3,9 km da Praça Sete, com saída direta pelas avenidas Francisco Sá, do Contorno e Amazonas, facilitando deslocamentos de carro, ônibus ou bicicleta para a região central.',
      },
      {
        pergunta: 'Quais serviços e referências ficam próximos ao Prado?',
        resposta:
          'A região conta com acesso próximo a importantes polos de serviços e saúde, como o Hospital Mater Dei, o Hospital Felício Rocho, o Colégio Pio XII e o supermercado VerdeMar.',
      },
      {
        pergunta: 'Por que o Prado atrai quem busca studios e apartamentos compactos?',
        resposta:
          'A combinação de transporte acessível, comércio de bairro e proximidade a hospitais e ao Centro mantém procura constante tanto de moradores individuais quanto de quem busca imóvel para locação.',
      },
      {
        pergunta: 'Que tipo de empreendimento novo costuma surgir no Prado?',
        resposta:
          'Por ser um bairro já consolidado e com lotes urbanos disputados, os projetos recentes no Prado tendem a ter escala mais enxuta, priorizando studios compactos, áreas comuns funcionais e custo condominial controlado.',
      },
    ],
  },
  {
    slug: 'santa-efigenia',
    nome: 'Santa Efigênia',
    regiao: 'Região Centro-Sul / Leste',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    tituloSeo: 'Lançamentos em Santa Efigênia, Belo Horizonte | Terraço',
    descricaoSeo:
      'Guia do bairro Santa Efigênia em BH: polo médico-hospitalar, metrô, Praça Floriano Peixoto, Shopping Boulevard e lançamentos de studios e 2 suítes.',
    resumo:
      'Bairro tradicional na região central de Belo Horizonte, referência pelo polo médico-hospitalar, pela Praça Floriano Peixoto e pela facilidade de fazer o dia a dia a pé ou de metrô.',
    mobilidade:
      'Atendido pela Estação Santa Efigênia do metrô e cortado por eixos como a Av. dos Andradas, Av. do Contorno e Av. Brasil, com acesso rápido à Savassi, Funcionários e Centro.',
    servicos:
      'Concentra importantes hospitais (Hospital da Unimed, Santa Casa, Hospital das Clínicas e Faculdade de Medicina da UFMG), além do Shopping Boulevard, escolas, cafés e comércio de rua consolidado.',
    perfilImoveis:
      'Bairro que combina prédios residenciais tradicionais com empreendimentos contemporâneos voltados para rotina a pé: studios, apartamentos de 1 quarto e opções de 2 suítes procurados tanto para moradia quanto para locação.',
    matchBairros: ['Santa Efigênia'],
    media: {
      url: '/images/lancamentos/upside-square/piscina-vista-ampla.webp',
      alt: 'Área da piscina climatizada com vista panorâmica do Upside Square em Santa Efigênia',
      width: 803,
      height: 584,
      caption: 'Upside Square · Santa Efigênia',
    },
    published: true,
    order: 2,
    faqs: [
      {
        pergunta: 'Por que o Santa Efigênia é tão procurado para morar e investir?',
        resposta:
          'A proximidade à área hospitalar, à Faculdade de Medicina da UFMG, ao Shopping Boulevard e ao metrô mantém liquidez constante tanto para quem trabalha na região central quanto para investidores focados em locação.',
      },
      {
        pergunta: 'O bairro Santa Efigênia tem acesso fácil ao metrô?',
        resposta:
          'Sim. A Estação Santa Efigênia do metrô fica na Av. dos Andradas e conecta o bairro rapidamente ao Centro, à Pampulha e a Contagem, além da ampla oferta de linhas de ônibus na Av. do Contorno e Av. Brasil.',
      },
      {
        pergunta: 'Quais tipos de apartamentos novos existem no Santa Efigênia?',
        resposta:
          'A oferta recente no bairro reúne desde studios compactos e unidades de 1 quarto até apartamentos de 2 suítes e opções com terraço descoberto, normalmente em condomínios com coworking, lavanderia compartilhada e lazer no prédio.',
      },
      {
        pergunta: 'Quais áreas de lazer e conveniência ficam próximas ao bairro?',
        resposta:
          'Além da Praça Floriano Peixoto, muito usada para caminhadas e lazer ao ar livre, o bairro está ao lado do Shopping Boulevard, do Parque Municipal e de bares e restaurantes do Santa Tereza e Funcionários.',
      },
    ],
  },
  {
    slug: 'serrano',
    nome: 'Serrano',
    regiao: 'Região Noroeste',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    tituloSeo: 'Lançamentos no Serrano, Belo Horizonte | Terraço',
    descricaoSeo:
      'Guia do bairro Serrano em BH: continuidade da Av. Abílio Machado ao lado do Castelo, áreas verdes preservadas e lançamentos de 2 quartos com suíte.',
    resumo:
      'Bairro em expansão na Região Noroeste de Belo Horizonte, na continuidade da Av. Abílio Machado ao lado do Castelo, combinando áreas verdes preservadas e bom custo-benefício.',
    mobilidade:
      'Ligação direta pela Av. Abílio Machado e proximidade à Av. Heráclito Mourão de Miranda e ao Anel Rodoviário, conectando com praticidade a Pampulha, o bairro Castelo e Contagem.',
    servicos:
      'Comércio de bairro completo ao longo da Av. Abílio Machado e da Rua Serrana, com supermercados, bancos, farmácias, escolas, academias e acesso rápido aos serviços do Castelo e da Pampulha.',
    perfilImoveis:
      'Boa relação entre metragem, lazer e valor por metro quadrado na Região Noroeste, reunindo condomínios novos de 1 e 2 quartos com suíte, garagem e contato visual com áreas verdes do entorno.',
    matchBairros: ['Serrano'],
    media: {
      url: '/images/lancamentos/horizon/cover.webp',
      alt: 'Fachada do residencial Horizon cercado por área verde no Serrano, Belo Horizonte',
      width: 641,
      height: 576,
      caption: 'Horizon · Serrano',
    },
    published: true,
    order: 3,
    faqs: [
      {
        pergunta: 'Onde fica localizado o bairro Serrano em Belo Horizonte?',
        resposta:
          'O Serrano fica na Região Noroeste de BH, na continuidade da Av. Abílio Machado, fazendo divisa com o bairro Castelo, o Jardim Alvorada e o município de Contagem.',
      },
      {
        pergunta: 'O que costuma atrair compradores nos lançamentos do Serrano?',
        resposta:
          'Quem escolhe o Serrano geralmente busca melhor custo-benefício por metro quadrado sem abrir mão de condomínio com lazer, plantas de 1 e 2 quartos com suíte, opções com varanda ou área privativa descoberta e proximidade a áreas verdes.',
      },
      {
        pergunta: 'O Serrano tem comércio e serviços por perto?',
        resposta:
          'Sim. A região conta com o corredor comercial da Av. Abílio Machado — um dos mais completos da Região Noroeste — além da proximidade a supermercados, escolas e restaurantes do bairro Castelo.',
      },
      {
        pergunta: 'Como é o acesso do Serrano para a Pampulha e o Centro?',
        resposta:
          'O deslocamento ocorre pela Av. Abílio Machado e pela Av. Heráclito Mourão de Miranda em direção à Pampulha e à Av. Presidente Antônio Carlos, além de ligação rápida ao Anel Rodoviário.',
      },
    ],
  },
  {
    slug: 'buritis',
    nome: 'Buritis',
    regiao: 'Região Oeste',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    tituloSeo: 'Morar no Buritis, Belo Horizonte | Terraço',
    descricaoSeo:
      'Guia do bairro Buritis em BH: UniBH, Parque Aggeo Pio Sobrinho, gastronomia na Av. Professor Mário Werneck e oportunidades na região Oeste.',
    resumo:
      'Um dos bairros mais procurados por famílias e jovens profissionais na Região Oeste de Belo Horizonte, com vida própria, parques arborizados e forte polo gastronômico e universitário.',
    mobilidade:
      'Estruturado em torno da Av. Professor Mário Werneck e conectado à Av. Barão Homem de Melo, Av. Raja Gabaglia e Anel Rodoviário, fazendo divisa imediata com o bairro Estoril.',
    servicos:
      'Reúne o campus do UniBH, o Parque Municipal Aggeo Pio Sobrinho, escolas tradicionais, supermercados, academias, clínicas e uma ampla variedade de bares, cafés e restaurantes.',
    perfilImoveis:
      'Mercado residencial consolidado com alta procura por apartamentos de 1 e 2 quartos em condomínios com lazer. Como restam poucos terrenos amplos no próprio Buritis, muitos compradores estendem a busca ao Estoril vizinho para manter a rotina na região.',
    matchBairros: ['Buritis'],
    nearbyBairros: ['Estoril'],
    media: {
      url: '/images/lancamentos/prime-view/piscina.webp',
      alt: 'Piscina e área de lazer do Prime View na divisa entre Estoril e Buritis',
      width: 800,
      height: 550,
      caption: 'Divisa Buritis / Estoril · Prime View',
    },
    published: true,
    order: 4,
    faqs: [
      {
        pergunta: 'Por que o Buritis é um dos bairros mais buscados de BH?',
        resposta:
          'O Buritis funciona como um bairro autossuficiente: oferece escolas, faculdade (UniBH), supermercados, gastronomia variada na Av. Professor Mário Werneck e contato com o verde no Parque Aggeo Pio Sobrinho.',
      },
      {
        pergunta: 'Por que há menos lançamentos novos dentro do próprio Buritis?',
        resposta:
          'Por ser um bairro já bastante consolidado e adensado, há menos terrenos amplos disponíveis para novos condomínios com lazer completo. Por isso, empreendimentos no bairro vizinho Estoril acabam atendendo quem quer morar a poucos minutos da Mário Werneck.',
      },
      {
        pergunta: 'O Estoril é uma boa alternativa para quem procura apartamento no Buritis?',
        resposta:
          'Sim. O Estoril faz divisa direta com o Buritis, permite acessar os mesmos serviços e escolas em poucos minutos e costuma oferecer terrenos maiores, vista panorâmica e saída mais ágil pela Av. Barão Homem de Melo.',
      },
      {
        pergunta: 'Como saber quando surgir um novo lançamento no Buritis?',
        resposta:
          'Você pode abrir uma conversa no WhatsApp direto por esta página para ser avisado pela equipe da Terraço assim que um novo empreendimento no Buritis entrar em pré-lançamento.',
      },
    ],
  },
];

export function getBairroBySlug(slug: string): BairroGuide | undefined {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) {
    return undefined;
  }
  return BAIRROS_BH.find((bairro) => bairro.slug === normalized);
}
