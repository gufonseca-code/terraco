export interface CatalogGuidePillar {
  readonly index: string;
  readonly title: string;
  readonly content: string;
}

export interface CatalogFaqItem {
  readonly pergunta: string;
  readonly resposta: string;
}

export const LANCAMENTOS_BUYING_GUIDE_INTRO =
  'Comparar lançamentos imobiliários em Belo Horizonte exige olhar além da fachada: localização real, tipologia da planta, cronograma de obra e formato de pagamento mudam o custo total e a liquidez do imóvel.';

export const LANCAMENTOS_BUYING_GUIDE_PILLARS: readonly CatalogGuidePillar[] = [
  {
    index: '01',
    title: 'Regiões e rotina em BH',
    content:
      'A escolha do bairro define o tempo diário de deslocamento e o potencial de valorização. Na Região Oeste, bairros como Estoril e Buritis oferecem ruas arborizadas, comércio autônomo e saída rápida pela Av. Barão Homem de Melo e Av. Raja Gabaglia. No Prado e em Santa Efigênia, a proximidade ao Centro, a polos hospitalares e ao metrô favorece quem busca fazer o dia a dia a pé ou investir em locação. Já na Região Noroeste, o Serrano entrega boa relação entre metragem, áreas verdes e valor por metro quadrado ao lado do Castelo.',
  },
  {
    index: '02',
    title: 'Tipologias e aproveitamento de planta',
    content:
      'Studios compactos entre 28 e 35 m² concentram procura em áreas centrais e hospitalares, com condomínio enxuto e alta liquidez para locação. Apartamentos de 1 e 2 quartos com suíte entre 45 e 75 m² atendem casais, famílias pequenas e quem trabalha em home office. Unidades Garden e coberturas lineares ampliam a área externa privativa mantendo a segurança e a infraestrutura de lazer de um condomínio completo.',
  },
  {
    index: '03',
    title: 'Fases de obra e formatos de pagamento',
    content:
      'Em pré-lançamentos e obras em andamento, o comprador costuma diluir a entrada durante a construção, com saldo atualizado pelo INCC até a entrega das chaves e financiamento bancário ou quitação na etapa final. Em projetos a preço de custo ou com fluxo direto, as parcelas mensais seguem o cronograma da obra sem juros bancários tradicionais, o que permite planejar o orçamento com previsibilidade.',
  },
  {
    index: '04',
    title: 'O que conferir antes de visitar',
    content:
      'Antes de agendar visita ao decorado ou ao terreno, vale revisar a metragem privativa real, a presença de vaga de garagem vinculada, os itens de lazer entregues equipados, a previsão de entrega e a validade da tabela vigente. No catálogo do Terraço, essas informações ficam abertas em cada ficha para você comparar empreendimentos lado a lado com tranquilidade.',
  },
];

export const LANCAMENTOS_CATALOG_FAQS: readonly CatalogFaqItem[] = [
  {
    pergunta: 'Como escolher entre comprar apartamento na planta ou pronto em Belo Horizonte?',
    resposta:
      'Comprar na planta permite parcelar a entrada durante a obra, escolher andar e posição solar com mais calma e aproveitar valores iniciais de lançamento. Já o imóvel pronto atende quem precisa se mudar em curto prazo ou deseja gerar renda de locação imediatamente após a escritura.',
  },
  {
    pergunta: 'Qual a diferença entre fluxo direto com a construtora e financiamento bancário?',
    resposta:
      'No fluxo direto, o pagamento do imóvel ou da entrada é feito diretamente à construtora durante o período de obras, normalmente corrigido pelo INCC. No financiamento bancário, o comprador paga um sinal e parcelas menores durante a construção e financia o saldo restante com um banco após a emissão do Habite-se.',
  },
  {
    pergunta: 'Os preços e plantas exibidos no catálogo do Terraço são atualizados?',
    resposta:
      'Sim. Cada empreendimento exibe as tipologias, metragens privativas, previsão de entrega e valores de referência conforme a tabela vigente da construtora. Quando o preço estiver sob consulta ou houver unidades promocionais, nossa equipe confirma a disponibilidade atualizada direto no WhatsApp.',
  },
  {
    pergunta: 'Quais bairros de BH têm maior liquidez para studios e apartamentos de 2 quartos?',
    resposta:
      'Studios apresentam forte demanda em bairros próximos a polos hospitalares, universidades e eixos de transporte, como Santa Efigênia e Prado. Apartamentos de 2 quartos com suíte e lazer completo têm procura constante em bairros residenciais consolidados e em expansão, como Estoril, entorno do Buritis e Serrano.',
  },
  {
    pergunta: 'Como posso comparar dois lançamentos ou agendar uma visita?',
    resposta:
      'Você pode salvar seus empreendimentos favoritos no catálogo para abrir o comparativo lado a lado de metragens, dormitórios, vagas e entrega. Quando quiser ver a tabela completa de unidades ou marcar visita ao estande, basta iniciar uma conversa no WhatsApp diretamente pela página do empreendimento.',
  },
];
