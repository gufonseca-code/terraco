import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { TestBed } from '@angular/core/testing';
import { PreloadAllModules, PreloadingStrategy, Router } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { appConfig, TERRACO_IMAGE_WIDTH_VARIANTS, terracoImageLoader } from './app.config';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const LAUNCH_IMAGES_DIR = path.join(PUBLIC_DIR, 'images/lancamentos');
const VARIANT_SUFFIX_RE = /-\d+w\.webp$/i;

function listOriginalLaunchWebps(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listOriginalLaunchWebps(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.webp') &&
      !VARIANT_SUFFIX_RE.test(entry.name)
    ) {
      const relPath = `/${path.relative(PUBLIC_DIR, fullPath).split(path.sep).join('/')}`;
      results.push(relPath);
    }
  }
  return results.sort();
}

describe('appConfig', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers],
    });
  });

  it('does not enable PreloadAllModules eager preloading', () => {
    const strategy = TestBed.inject(PreloadingStrategy, null, { optional: true });
    expect(strategy).not.toBeInstanceOf(PreloadAllModules);
  });

  it('configures the Angular Router', () => {
    const router = TestBed.inject(Router);
    expect(router).toBeDefined();
    expect(router.config.length).toBeGreaterThan(0);
  });
});

describe('terracoImageLoader', () => {
  it('selects the smallest available cover variant >= requested width', () => {
    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/cover.webp',
        width: 180,
      }),
    ).toBe('/images/lancamentos/prime-view/cover-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/cover.webp',
        width: 400,
      }),
    ).toBe('/images/lancamentos/prime-view/cover-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/cover.webp',
        width: 500,
      }),
    ).toBe('/images/lancamentos/prime-view/cover-640w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/horizon/cover.webp',
        width: 640,
      }),
    ).toBe('/images/lancamentos/horizon/cover.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/upside-square/cover.webp',
        width: 350,
      }),
    ).toBe('/images/lancamentos/upside-square/cover-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/brumadinho-165/cover.webp',
        width: 640,
      }),
    ).toBe('/images/lancamentos/brumadinho-165/cover-640w.webp');
  });

  it('selects width-matched variants for neighborhood and gallery images', () => {
    expect(
      terracoImageLoader({
        src: '/images/lancamentos/brumadinho-165/localizacao-prado.webp',
        width: 400,
      }),
    ).toBe('/images/lancamentos/brumadinho-165/localizacao-prado-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/brumadinho-165/localizacao-prado.webp',
        width: 640,
      }),
    ).toBe('/images/lancamentos/brumadinho-165/localizacao-prado-640w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/brumadinho-165/localizacao-prado.webp',
        width: 800,
      }),
    ).toBe('/images/lancamentos/brumadinho-165/localizacao-prado-800w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/brumadinho-165/localizacao-prado.webp',
        width: 1200,
      }),
    ).toBe('/images/lancamentos/brumadinho-165/localizacao-prado-1200w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/upside-square/piscina-vista-ampla.webp',
        width: 400,
      }),
    ).toBe('/images/lancamentos/upside-square/piscina-vista-ampla-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/upside-square/piscina-vista-ampla.webp',
        width: 640,
      }),
    ).toBe('/images/lancamentos/upside-square/piscina-vista-ampla-640w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/piscina.webp',
        width: 400,
      }),
    ).toBe('/images/lancamentos/prime-view/piscina-400w.webp');

    expect(
      terracoImageLoader({
        src: '/images/lancamentos/prime-view/piscina.webp',
        width: 640,
      }),
    ).toBe('/images/lancamentos/prime-view/piscina-640w.webp');
  });

  it('falls back to original src when width is omitted, non-positive, or exceeds largest variant', () => {
    const pradoSrc = '/images/lancamentos/brumadinho-165/localizacao-prado.webp';
    expect(terracoImageLoader({ src: pradoSrc })).toBe(pradoSrc);
    expect(terracoImageLoader({ src: pradoSrc, width: 0 })).toBe(pradoSrc);
    expect(terracoImageLoader({ src: pradoSrc, width: -100 })).toBe(pradoSrc);
    expect(terracoImageLoader({ src: pradoSrc, width: 1216 })).toBe(pradoSrc);

    const piscinaSrc = '/images/lancamentos/prime-view/piscina.webp';
    expect(terracoImageLoader({ src: piscinaSrc, width: 800 })).toBe(piscinaSrc);
  });

  it('falls back to original src for unmapped local paths and remote URLs', () => {
    const unmappedLocal = '/images/lancamentos/unknown/missing.webp';
    expect(terracoImageLoader({ src: unmappedLocal, width: 400 })).toBe(unmappedLocal);

    const remoteUrl = 'https://firebasestorage.googleapis.com/v0/b/terraco/o/gallery.webp';
    expect(terracoImageLoader({ src: remoteUrl, width: 400 })).toBe(remoteUrl);

    expect(terracoImageLoader({ src: 'toString', width: 400 })).toBe('toString');
  });

  it('registers 100% of original WebP assets in public/images/lancamentos/ and keeps every variant on disk', () => {
    const originalWebps = listOriginalLaunchWebps(LAUNCH_IMAGES_DIR);
    expect(originalWebps.length).toBeGreaterThan(0);

    for (const src of originalWebps) {
      expect(
        Object.hasOwn(TERRACO_IMAGE_WIDTH_VARIANTS, src),
        `Missing manifest entry for original WebP: ${src}`,
      ).toBe(true);
    }

    for (const [src, widths] of Object.entries(TERRACO_IMAGE_WIDTH_VARIANTS)) {
      const sourceFile = path.join(PUBLIC_DIR, src.replace(/^\//, ''));
      expect(existsSync(sourceFile), `Missing source image: ${sourceFile}`).toBe(true);

      for (const width of widths) {
        const variantSrc = terracoImageLoader({ src, width });
        const variantFile = path.join(PUBLIC_DIR, variantSrc.replace(/^\//, ''));
        expect(existsSync(variantFile), `Missing variant image: ${variantFile}`).toBe(true);
      }
    }
  });
});
