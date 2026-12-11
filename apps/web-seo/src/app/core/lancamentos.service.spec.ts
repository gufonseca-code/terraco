import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_MEDIA_EMBED_ORIGINS,
  buildGalleryCategoryOptions,
  isAllowedMediaEmbedUrl,
  isLaunchMediaCategory,
  LANCAMENTOS,
} from './lancamentos.data';
import { normalizeLancamento } from './lancamentos.service';

describe('Lancamentos media categorization & embed allowlist', () => {
  it('validates allowed HTTPS embed origins and rejects disallowed or non-HTTPS URLs', () => {
    expect(isAllowedMediaEmbedUrl('https://www.youtube-nocookie.com/embed/abc123')).toBe(true);
    expect(isAllowedMediaEmbedUrl('https://player.vimeo.com/video/123456')).toBe(true);
    expect(isAllowedMediaEmbedUrl('https://my.matterport.com/show/?m=abc123')).toBe(true);
    expect(isAllowedMediaEmbedUrl('https://roundme.com/embed/999')).toBe(true);

    expect(isAllowedMediaEmbedUrl('http://www.youtube-nocookie.com/embed/abc123')).toBe(false);
    expect(isAllowedMediaEmbedUrl('https://www.youtube.com/embed/abc123')).toBe(false);
    expect(isAllowedMediaEmbedUrl('https://evil.example.com/embed/abc123')).toBe(false);
    expect(isAllowedMediaEmbedUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedMediaEmbedUrl('https://user:pass@player.vimeo.com/video/123')).toBe(false);
    expect(isAllowedMediaEmbedUrl('')).toBe(false);
    expect(isAllowedMediaEmbedUrl(null)).toBe(false);
  });

  it('recognizes valid LaunchMediaCategory values', () => {
    expect(isLaunchMediaCategory('apartamento')).toBe(true);
    expect(isLaunchMediaCategory('lazer')).toBe(true);
    expect(isLaunchMediaCategory('fachada')).toBe(true);
    expect(isLaunchMediaCategory('implantacao')).toBe(true);
    expect(isLaunchMediaCategory('outro')).toBe(false);
    expect(isLaunchMediaCategory(undefined)).toBe(false);
  });

  it('computes ordered gallery category options with tabular counts', () => {
    const options = buildGalleryCategoryOptions([
      { url: '/a.webp', alt: 'Fachada', category: 'fachada' },
      { url: '/b.webp', alt: 'Piscina', category: 'lazer' },
      { url: '/c.webp', alt: 'Sala', category: 'apartamento' },
      { url: '/d.webp', alt: 'Suíte', category: 'apartamento' },
      { url: '/e.webp', alt: 'Sem categoria' },
    ]);

    expect(options).toEqual([
      { id: 'all', label: 'Todas', count: 5 },
      { id: 'apartamento', label: 'Apartamento', count: 2 },
      { id: 'lazer', label: 'Lazer', count: 1 },
      { id: 'fachada', label: 'Fachada', count: 1 },
    ]);
  });

  it('normalizes legacy untagged gallery items and filters disallowed embed URLs in normalizeLancamento', () => {
    const normalized = normalizeLancamento('prime-view', {
      nome: 'Prime View',
      galeria: [
        { url: '/images/a.webp', alt: 'Legacy sem categoria' },
        { url: '/images/b.webp', alt: 'Sala', category: 'apartamento', width: 800, height: 600 },
        { url: '/images/c.webp', alt: 'Categoria inválida', category: 'invalida' },
        { url: '', alt: 'Sem URL' },
      ],
      videos: [
        {
          url: 'https://www.youtube-nocookie.com/embed/xyz',
          title: 'Tour guiado',
          duration: '2:10',
        },
        {
          url: 'https://evil.example.com/embed/bad',
          title: 'Não autorizado',
        },
      ],
      tour360: {
        url: 'https://my.matterport.com/show/?m=abc123',
        title: 'Tour 360°',
      },
    });

    expect(normalized.galeria).toEqual([
      { url: '/images/a.webp', alt: 'Legacy sem categoria' },
      { url: '/images/b.webp', alt: 'Sala', width: 800, height: 600, category: 'apartamento' },
      { url: '/images/c.webp', alt: 'Categoria inválida' },
    ]);
    expect(normalized.videos).toEqual([
      {
        url: 'https://www.youtube-nocookie.com/embed/xyz',
        title: 'Tour guiado',
        duration: '2:10',
      },
    ]);
    expect(normalized.tour360).toEqual({
      url: 'https://my.matterport.com/show/?m=abc123',
      title: 'Tour 360°',
    });
  });

  it('tags every gallery photo across all static launches with a valid category', () => {
    for (const launch of LANCAMENTOS) {
      for (const media of launch.galeria ?? []) {
        expect(isLaunchMediaCategory(media.category)).toBe(true);
      }
    }
  });

  it('keeps server.ts and firebase.json frame-src CSP allowlists in sync with ALLOWED_MEDIA_EMBED_ORIGINS', () => {
    const repoRoot = resolve(process.cwd(), '../..');
    const serverTs = readFileSync(resolve(repoRoot, 'apps/web-seo/src/server.ts'), 'utf8');
    const firebaseJson = readFileSync(resolve(repoRoot, 'firebase.json'), 'utf8');

    for (const origin of ALLOWED_MEDIA_EMBED_ORIGINS) {
      expect(serverTs).toContain(origin);
      expect(firebaseJson).toContain(origin);
    }
  });
});
