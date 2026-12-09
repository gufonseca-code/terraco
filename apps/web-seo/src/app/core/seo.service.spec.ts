import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH, BairroGuide } from './bairros.data';
import { SeoService } from './seo.service';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';

describe('SeoService', () => {
  let service: SeoService;
  let meta: Meta;
  let title: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(SeoService);
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
  });

  function getMetaContent(selector: string): string | null {
    return meta.getTag(selector)?.content ?? null;
  }

  describe('updateLegalMeta', () => {
    it('sets complete Open Graph and Twitter tags for /privacidade, overwriting stale homepage defaults', () => {
      service.updateHomeMeta();
      service.updateLegalMeta('privacidade');

      const expectedTitle = `Política de Privacidade | ${SITE_NAME}`;
      const expectedDescription =
        'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/privacidade`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:width"')).toBe('1024');
      expect(getMetaContent('property="og:image:height"')).toBe('614');
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Política de Privacidade — ${SITE_NAME}`,
      );
      expect(getMetaContent('property="og:image:alt"')).not.toContain('Prime View');

      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    });

    it('sets complete Open Graph and Twitter tags for /termos, overwriting stale homepage defaults', () => {
      service.updateHomeMeta();
      service.updateLegalMeta('termos');

      const expectedTitle = `Termos de Uso | ${SITE_NAME}`;
      const expectedDescription =
        'Termos de Uso e condições gerais de navegação na plataforma Terraço.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/termos`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:width"')).toBe('1024');
      expect(getMetaContent('property="og:image:height"')).toBe('614');
      expect(getMetaContent('property="og:image:alt"')).toBe(`Termos de Uso — ${SITE_NAME}`);
      expect(getMetaContent('property="og:image:alt"')).not.toContain('Prime View');

      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    });
  });

  describe('updateBairroMeta', () => {
    it.each(BAIRROS_BH)(
      'uses neighborhood-specific absolute image URL, dimensions, and alt for /bairros/$slug',
      (bairro) => {
        service.updateBairroMeta(bairro);

        const expectedImageUrl = `${SITE_URL}${bairro.media!.url}`;

        expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/bairros/${bairro.slug}`);
        expect(getMetaContent('property="og:title"')).toBe(bairro.tituloSeo);
        expect(getMetaContent('property="og:description"')).toBe(bairro.descricaoSeo);
        expect(getMetaContent('property="og:image"')).toBe(expectedImageUrl);
        expect(getMetaContent('property="og:image:width"')).toBe(String(bairro.media!.width));
        expect(getMetaContent('property="og:image:height"')).toBe(String(bairro.media!.height));
        expect(getMetaContent('property="og:image:alt"')).toBe(bairro.media!.alt);

        expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
        expect(getMetaContent('name="twitter:title"')).toBe(bairro.tituloSeo);
        expect(getMetaContent('name="twitter:description"')).toBe(bairro.descricaoSeo);
        expect(getMetaContent('name="twitter:image"')).toBe(expectedImageUrl);
        expect(getMetaContent('property="og:image"')).not.toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      },
    );

    it('falls back to default image and neighborhood-specific alt when bairro.media is absent', () => {
      const bairroWithoutMedia: BairroGuide = {
        ...BAIRROS_BH[1],
        media: undefined,
      };

      service.updateBairroMeta(bairroWithoutMedia);

      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:width"')).toBe('1024');
      expect(getMetaContent('property="og:image:height"')).toBe('614');
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Guia do bairro ${bairroWithoutMedia.nome}, ${bairroWithoutMedia.cidade} — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    });

    it('preserves absolute https image URLs and falls back to neighborhood alt when media.alt is blank', () => {
      const externalImageUrl = 'https://cdn.example.com/bairros/prado-hero.webp';
      const bairroWithExternalMedia: BairroGuide = {
        ...BAIRROS_BH[1],
        media: {
          url: externalImageUrl,
          alt: '   ',
          width: 1200,
          height: 630,
          caption: 'Prado',
        },
      };

      service.updateBairroMeta(bairroWithExternalMedia);

      expect(getMetaContent('property="og:image"')).toBe(externalImageUrl);
      expect(getMetaContent('property="og:image:width"')).toBe('1200');
      expect(getMetaContent('property="og:image:height"')).toBe('630');
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Guia do bairro ${bairroWithExternalMedia.nome}, ${bairroWithExternalMedia.cidade} — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:image"')).toBe(externalImageUrl);
    });
  });
});
