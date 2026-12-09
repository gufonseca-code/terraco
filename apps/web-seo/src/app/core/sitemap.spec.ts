import { describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { type ServerBairrosReader } from './bairros.service';
import { type ServerLaunchesReader } from './lancamentos.service';
import { generateSitemapXml } from './sitemap';

describe('generateSitemapXml', () => {
  it('uses serverLaunchesReader and serverBairrosReader to build sitemap XML', async () => {
    const remoteBairro: BairroGuide = {
      ...BAIRROS_BH[0],
      slug: 'savassi',
      nome: 'Savassi',
      published: true,
      order: 99,
      updatedAt: '2026-12-01T12:00:00.000Z',
    };

    const serverLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const serverBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockResolvedValue([remoteBairro]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };

    const xml = await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader,
      serverBairrosReader,
    });

    expect(serverLaunchesReader.loadList).toHaveBeenCalledTimes(1);
    expect(serverBairrosReader.loadList).toHaveBeenCalledTimes(1);
    expect(xml).toContain('<loc>https://meuterraco.com.br/bairros</loc>\n  </url>');
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/bairros/savassi</loc>\n    <lastmod>2026-12-01</lastmod>',
    );
  });

  it('forwards explicit defaultLastMod when provided by the caller', async () => {
    const serverLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const serverBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };

    const xml = await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader,
      serverBairrosReader,
      defaultLastMod: '2026-12-05',
    });

    expect(xml).toContain(
      '<loc>https://meuterraco.com.br</loc>\n    <lastmod>2026-12-05</lastmod>',
    );
  });

  it('falls back to static initialData bairros when serverBairrosReader rejects', async () => {
    const serverLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const serverBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
      loadBySlug: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
    };

    const xml = await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader,
      serverBairrosReader,
    });

    expect(serverBairrosReader.loadList).toHaveBeenCalledTimes(1);
    expect(xml).toContain('<loc>https://meuterraco.com.br/bairros</loc>');
    expect(xml).toContain('<loc>https://meuterraco.com.br/bairros/estoril</loc>');
    expect(xml).not.toContain('<lastmod>');
  });
});
