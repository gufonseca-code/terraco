import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { SeoService } from './seo.service';

const MIN_TITLE_LENGTH = 30;
const MAX_TITLE_LENGTH = 60;
const MIN_DESCRIPTION_LENGTH = 70;
const MAX_DESCRIPTION_LENGTH = 160;

describe('SeoService', () => {
  let service: SeoService;
  let title: Title;
  let meta: Meta;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(SeoService);
    title = TestBed.inject(Title);
    meta = TestBed.inject(Meta);
  });

  function getMetaDescription(): string {
    return meta.getTag('name="description"')?.content ?? '';
  }

  function expectSeoBounds(routeLabel: string): void {
    const pageTitle = title.getTitle();
    const description = getMetaDescription();

    expect(
      pageTitle.length,
      `${routeLabel}: title "${pageTitle}" (${pageTitle.length} chars) should be between ${MIN_TITLE_LENGTH} and ${MAX_TITLE_LENGTH}`,
    ).toBeGreaterThanOrEqual(MIN_TITLE_LENGTH);
    expect(
      pageTitle.length,
      `${routeLabel}: title "${pageTitle}" (${pageTitle.length} chars) should be between ${MIN_TITLE_LENGTH} and ${MAX_TITLE_LENGTH}`,
    ).toBeLessThanOrEqual(MAX_TITLE_LENGTH);

    expect(
      description.length,
      `${routeLabel}: description "${description}" (${description.length} chars) should be between ${MIN_DESCRIPTION_LENGTH} and ${MAX_DESCRIPTION_LENGTH}`,
    ).toBeGreaterThanOrEqual(MIN_DESCRIPTION_LENGTH);
    expect(
      description.length,
      `${routeLabel}: description "${description}" (${description.length} chars) should be between ${MIN_DESCRIPTION_LENGTH} and ${MAX_DESCRIPTION_LENGTH}`,
    ).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
  }

  it('keeps static sitemap routes within SEO title and description bounds', () => {
    service.updateHomeMeta();
    expectSeoBounds('/');

    service.updateLancamentosMeta(LANCAMENTOS);
    expectSeoBounds('/lancamentos');

    service.updateBairrosIndexMeta(BAIRROS_BH);
    expectSeoBounds('/bairros');

    service.updateLegalMeta('privacidade');
    expectSeoBounds('/privacidade');

    service.updateLegalMeta('termos');
    expectSeoBounds('/termos');
  });

  it('keeps all launch detail routes within SEO title and description bounds', () => {
    expect(LANCAMENTOS.length).toBeGreaterThan(0);

    for (const lancamento of LANCAMENTOS) {
      service.updateLancamentoDetailMeta(lancamento);
      expectSeoBounds(`/lancamentos/${lancamento.slug}`);
    }
  });

  it('keeps dynamic launch descriptions within bounds without mid-word truncation', () => {
    const baseLaunch = LANCAMENTOS[0];
    const longLaunch: Lancamento = {
      ...baseLaunch,
      slug: 'residencial-mirante-das-alterosas-premium',
      nome: 'Residencial Mirante das Alterosas Exclusive Collection',
      bairro: 'Belvedere',
      tagline:
        'Apartamentos de alto padrão com vista definitiva para a Serra do Curral e lazer completo',
      quartos:
        'Apartamentos amplos de 3 e 4 quartos com suíte master, closet e varanda gourmet integrada',
      metragem: '148,50 a 295,80 m² privativos com até 4 vagas livres na garagem',
    };

    service.updateLancamentoDetailMeta(longLaunch);
    expectSeoBounds(`/lancamentos/${longLaunch.slug}`);

    const description = getMetaDescription();
    expect(description.endsWith('…')).toBe(true);
    const beforeEllipsis = description.slice(0, -1);
    const lastWord = beforeEllipsis.split(/\s+/).at(-1) ?? '';
    expect(
      `${longLaunch.nome} (${longLaunch.bairro}, ${longLaunch.cidade}): ${longLaunch.quartos}, ${longLaunch.metragem}.`,
    ).toMatch(new RegExp(`\\b${lastWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
  });

  it('keeps all neighborhood detail routes within SEO title and description bounds', () => {
    expect(BAIRROS_BH.length).toBeGreaterThan(0);

    for (const bairro of BAIRROS_BH) {
      service.updateBairroMeta(bairro);
      expectSeoBounds(`/bairros/${bairro.slug}`);
    }
  });
});
