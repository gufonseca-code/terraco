import { describe, expect, it } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { LANCAMENTOS } from './lancamentos.data';
import type { Lancamento } from './lancamentos.helpers';
import { normalizeLancamento } from './lancamentos.service';
import {
  buildBairroMarkdown,
  buildBairrosIndexMarkdown,
  buildComparisonMarkdown,
  buildHomeMarkdown,
  buildLancamentosIndexMarkdown,
  buildLaunchMarkdown,
  buildLegalMarkdown,
  buildLlmsArtifacts,
  buildLlmsFullMarkdown,
  buildLlmsIndexMarkdown,
  computeCatalogLastModified,
  formatCurrencyBrlPlain,
} from './llms-builder';

function makeLaunch(slug: string, overrides: Partial<Lancamento> = {}): Lancamento {
  return normalizeLancamento(slug, {
    slug,
    nome: overrides.nome ?? slug,
    bairro: overrides.bairro ?? 'Estoril',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: overrides.endereco ?? 'Rua Exemplo, 100',
    tagline: overrides.tagline ?? 'Tagline do empreendimento.',
    quartos: overrides.quartos ?? '2 quartos com suíte',
    tipologias: overrides.tipologias ?? 'Tipo e Garden',
    metragem: overrides.metragem ?? '60 a 90 m²',
    vagas: overrides.vagas ?? '1 vaga',
    precoAPartirDe: overrides.precoAPartirDe ?? 500000,
    entrega: overrides.entrega ?? 'dezembro/2028',
    resumo: overrides.resumo ?? 'Resumo do lançamento.',
    imagem: '/images/test.webp',
    diferenciais: overrides.diferenciais ?? ['Lazer completo'],
    published: true,
    ...overrides,
  });
}

describe('llms-builder', () => {
  it('formats BRL currency with plain ASCII spaces and returns undefined for invalid values', () => {
    expect(formatCurrencyBrlPlain(596403)).toBe('R$ 596.403');
    expect(formatCurrencyBrlPlain(484676)).toBe('R$ 484.676');
    expect(formatCurrencyBrlPlain(0)).toBeUndefined();
    expect(formatCurrencyBrlPlain(-100)).toBeUndefined();
    expect(formatCurrencyBrlPlain(undefined)).toBeUndefined();
    expect(formatCurrencyBrlPlain(Number.NaN)).toBeUndefined();
  });

  it('builds /llms.txt with exact typologies, BRL starting prices, delivery dates, and /llms-full.txt link', () => {
    const llmsTxt = buildLlmsIndexMarkdown('https://meuterraco.com.br/', LANCAMENTOS, BAIRROS_BH);

    expect(llmsTxt).toContain(
      '[Prime View — Estoril](https://meuterraco.com.br/lancamentos/prime-view): 1 e 2 quartos com suíte, tipologias: Tipo, Garden, PCD e Cobertura Linear, 49,38 a 103,54 m², 1 e 2 vagas, a partir de R$ 484.676, entrega prevista para abril/2028',
    );
    expect(llmsTxt).toContain(
      '[Upside Square — Santa Efigênia](https://meuterraco.com.br/lancamentos/upside-square): Studios, 1 quarto, 2 quartos (1 suíte) e 2 suítes, tipologias: Studio, 1 Quarto, 2 Quartos (1 Suíte), 2 Suítes, Garden e High Garden, 30,10 a 122,25 m², Sob consulta conforme tipologia, a partir de R$ 596.403, entrega prevista para Março/2030',
    );
    expect(llmsTxt).toContain(
      '[Horizon — Serrano](https://meuterraco.com.br/lancamentos/horizon): 1 e 2 quartos com suíte, tipologias: Tipo com varanda e Garden, 52,36 a 83,34 m², 1 vaga (2 nas garden; PNE sem vaga), a partir de R$ 451.315, entrega prevista para novembro/2028',
    );
    expect(llmsTxt).toContain(
      '[Brumadinho 165 — Prado](https://meuterraco.com.br/lancamentos/brumadinho-165): Studios compactos, tipologias: Studio (5 layouts ilustrativos), 28,11 a ~29 m², 12 carro e 18 moto (opcionais), a partir de R$ 298.000, entrega prevista para Pré-lançamento (chaves no mês 36 ou 40)',
    );
    expect(llmsTxt).toContain('https://meuterraco.com.br/llms-full.txt');
    expect(llmsTxt).toContain('https://meuterraco.com.br/.well-known/ard.json');
    expect(llmsTxt).toContain('ARD v1.0');
  });

  it('excludes unpublished launches, unpublished neighborhoods, and empty slugs from all outputs', () => {
    const unpublishedLaunch = makeLaunch('rascunho-oculto', {
      nome: 'Rascunho Oculto',
      published: false,
      updatedAt: '2026-12-31T00:00:00.000Z',
    });
    const emptySlugLaunch = makeLaunch('   ', {
      nome: 'Sem Slug',
      slug: '   ',
      published: true,
    });
    const baseBairro = BAIRROS_BH[0];
    if (!baseBairro) {
      throw new Error('Expected BAIRROS_BH[0] fixture');
    }
    const unpublishedBairro: BairroGuide = {
      ...baseBairro,
      slug: 'bairro-oculto',
      nome: 'Bairro Oculto',
      published: false,
      updatedAt: '2026-12-31T00:00:00.000Z',
    };
    const emptySlugBairro: BairroGuide = {
      ...baseBairro,
      slug: '   ',
      nome: 'Bairro Sem Slug',
      published: true,
    };

    const undatedLaunches = LANCAMENTOS.map((item) => ({ ...item, updatedAt: undefined }));
    const artifacts = buildLlmsArtifacts(
      'https://meuterraco.com.br',
      [...undatedLaunches, unpublishedLaunch, emptySlugLaunch],
      [...BAIRROS_BH, unpublishedBairro, emptySlugBairro],
      { fallbackLastModified: new Date('2026-06-01T12:00:00.000Z') },
    );

    expect(artifacts.llmsTxt).not.toContain('Rascunho Oculto');
    expect(artifacts.llmsTxt).not.toContain('Sem Slug');
    expect(artifacts.llmsTxt).not.toContain('Bairro Oculto');
    expect(artifacts.llmsTxt).not.toContain('Bairro Sem Slug');
    expect(artifacts.llmsFullTxt).not.toContain('Rascunho Oculto');
    expect(artifacts.llmsFullTxt).not.toContain('Bairro Oculto');
    expect(artifacts.launchesBySlug.has('rascunho-oculto')).toBe(false);
    expect(artifacts.bairrosBySlug.has('bairro-oculto')).toBe(false);
    expect(artifacts.lastModified.toISOString()).toBe('2026-06-01T12:00:00.000Z');
  });

  it('builds complete per-launch markdown and omits internal/private fields', () => {
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square');
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
    if (!upsideSquare || !primeView) {
      throw new Error('Expected upside-square and prime-view fixtures');
    }

    const upsideMd = buildLaunchMarkdown('https://meuterraco.com.br/', upsideSquare);
    expect(upsideMd).toContain('# Upside Square — Santa Efigênia');
    expect(upsideMd).toContain('https://meuterraco.com.br/lancamentos/upside-square');
    expect(upsideMd).toContain('Studios, 1 quarto, 2 quartos (1 suíte) e 2 suítes');
    expect(upsideMd).toContain('R$ 596.403');
    expect(upsideMd).toContain('Março/2030');
    expect(upsideMd).toContain('Rua Domingos Vieira, nº 176');
    expect(upsideMd).toContain('## Diferenciais');
    expect(upsideMd).toContain('## Lazer e Infraestrutura');
    expect(upsideMd).toContain('## Plantas');
    expect(upsideMd).toContain('## Entorno e Mobilidade');

    // Internal/private fields must not leak into markdown output.
    expect(upsideMd).not.toContain('parkingPolicy');
    expect(upsideMd).not.toContain('searchTokens');
    expect(upsideMd).not.toContain('corCapa');
    expect(upsideMd).not.toContain('whatsappMensagem');

    const primeMd = buildLaunchMarkdown('https://meuterraco.com.br', primeView);
    expect(primeMd).toContain('Memorial de Incorporação R-4 da matrícula 167.015');
    expect(primeMd).toContain('## Condições Especiais e Pagamento');
  });

  it('builds complete per-bairro markdown and /llms-full.txt with FAQs and active launches', () => {
    const estoril = BAIRROS_BH.find((bairro) => bairro.slug === 'estoril');
    if (!estoril) {
      throw new Error('Expected estoril fixture');
    }

    const estorilMd = buildBairroMarkdown('https://meuterraco.com.br', estoril, LANCAMENTOS);
    expect(estorilMd).toContain('# Estoril — Belo Horizonte (MG)');
    expect(estorilMd).toContain('https://meuterraco.com.br/bairros/estoril');
    expect(estorilMd).toContain('## Mobilidade');
    expect(estorilMd).toContain('## Serviços e Comércio');
    expect(estorilMd).toContain('## Perfil dos Imóveis');
    expect(estorilMd).toContain(
      '[Prime View — Estoril](https://meuterraco.com.br/lancamentos/prime-view)',
    );
    expect(estorilMd).toContain('## Perguntas Frequentes');
    expect(estorilMd).toContain('Como é morar no bairro Estoril em Belo Horizonte?');

    const fullMd = buildLlmsFullMarkdown('https://meuterraco.com.br', LANCAMENTOS, BAIRROS_BH);
    expect(fullMd).toContain('# Terraço — Catálogo Completo em Markdown');
    expect(fullMd).toContain('### Prime View — Estoril');
    expect(fullMd).toContain('### Upside Square — Santa Efigênia');
    expect(fullMd).toContain('### Horizon — Serrano');
    expect(fullMd).toContain('### Brumadinho 165 — Prado');
    expect(fullMd).toContain('### Estoril — Belo Horizonte (MG)');
    expect(fullMd).toContain('Como é morar no bairro Estoril em Belo Horizonte?');
  });

  it('computes Last-Modified from the latest published updatedAt timestamp', () => {
    const fallback = new Date('2026-01-01T00:00:00.000Z');
    const latest = computeCatalogLastModified(
      [
        { slug: 'a', published: true, updatedAt: '2026-03-10T10:00:00.000Z' },
        { slug: 'b', published: true, updatedAt: '2026-05-20T15:30:00.000Z' },
        { slug: 'draft', published: false, updatedAt: '2026-12-25T00:00:00.000Z' },
      ],
      [{ slug: 'estoril', published: true, updatedAt: '2026-04-01' }],
      fallback,
    );

    expect(latest.toISOString()).toBe('2026-05-20T15:30:00.000Z');

    const fallbackResult = computeCatalogLastModified(
      [{ slug: 'a', published: true, updatedAt: 'invalid-date' }],
      [{ slug: 'estoril', published: true, updatedAt: null }],
      fallback,
    );
    expect(fallbackResult.toISOString()).toBe(fallback.toISOString());
  });

  it('builds standalone markdown documents for /index.md, /lancamentos.md, /bairros.md, /privacidade.md, and /termos.md', () => {
    const homeMd = buildHomeMarkdown('https://meuterraco.com.br/', LANCAMENTOS, BAIRROS_BH);
    expect(homeMd).toContain('# Terraço — Lançamentos Imobiliários em Belo Horizonte');
    expect(homeMd).toContain('https://meuterraco.com.br/lancamentos.md');
    expect(homeMd).toContain('https://meuterraco.com.br/bairros.md');
    expect(homeMd).toContain('https://meuterraco.com.br/comparar.md');
    expect(homeMd).toContain('https://meuterraco.com.br/privacidade.md');
    expect(homeMd).toContain('https://meuterraco.com.br/termos.md');
    expect(homeMd).toContain('Prime View');

    const lancamentosMd = buildLancamentosIndexMarkdown('https://meuterraco.com.br', LANCAMENTOS);
    expect(lancamentosMd).toContain('# Lançamentos Imobiliários em Belo Horizonte — Terraço');
    expect(lancamentosMd).toContain('https://meuterraco.com.br/lancamentos/prime-view.md');

    const bairrosMd = buildBairrosIndexMarkdown(
      'https://meuterraco.com.br',
      LANCAMENTOS,
      BAIRROS_BH,
    );
    expect(bairrosMd).toContain('# Guias de Bairros em Belo Horizonte — Terraço');
    expect(bairrosMd).toContain('https://meuterraco.com.br/bairros/estoril.md');

    const privacidadeMd = buildLegalMarkdown('https://meuterraco.com.br', 'privacidade');
    expect(privacidadeMd).toContain('# Política de Privacidade — Terraço');
    expect(privacidadeMd).toContain('1. O que coletamos e para quê');
    expect(privacidadeMd).toContain('LGPD');

    const termosMd = buildLegalMarkdown('https://meuterraco.com.br', 'termos');
    expect(termosMd).toContain('# Termos de Uso — Terraço');
    expect(termosMd).toContain('1. Finalidade do site');
  });

  it('builds dynamic /comparar.md with side-by-side table for matched slugs and summary list when empty', () => {
    const summaryMd = buildComparisonMarkdown('https://meuterraco.com.br', [], [], LANCAMENTOS);
    expect(summaryMd).toContain('# Comparar Lançamentos em Belo Horizonte — Terraço');
    expect(summaryMd).toContain('## Lançamentos Disponíveis para Comparação');
    expect(summaryMd).toContain('`prime-view`');

    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    const horizon = LANCAMENTOS.find((item) => item.slug === 'horizon')!;
    const comparedMd = buildComparisonMarkdown(
      'https://meuterraco.com.br',
      [primeView, horizon],
      ['prime-view', 'horizon', 'slug-inexistente'],
      LANCAMENTOS,
    );
    expect(comparedMd).toContain('# Comparativo: Prime View vs Horizon — Terraço');
    expect(comparedMd).toContain('| Critério | Prime View | Horizon |');
    expect(comparedMd).toContain('https://meuterraco.com.br/comparar?comparar=prime-view,horizon');
    expect(comparedMd).toContain('`slug-inexistente`');
  });
});
