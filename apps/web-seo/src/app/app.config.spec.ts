import { HttpClient } from '@angular/common/http';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type EnvironmentProviders, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PreloadAllModules, PreloadingStrategy, Router, type Routes } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  appConfig,
  buildTerracoSrcset,
  TERRACO_IMAGE_WIDTH_VARIANTS,
  terracoImageLoader,
} from './app.config';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const LAUNCH_IMAGES_DIR = path.join(PUBLIC_DIR, 'images/lancamentos');
const VARIANT_SUFFIX_RE = /-\d+w\.webp$/i;
const APP_CONFIG_FILE = path.resolve(process.cwd(), 'src/app/app.config.ts');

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

function flattenProviders(entries: readonly (Provider | EnvironmentProviders)[]): unknown[] {
  const result: unknown[] = [];
  for (const entry of entries) {
    if (Array.isArray(entry)) {
      result.push(...flattenProviders(entry));
    } else if (entry && typeof entry === 'object' && 'ɵproviders' in entry) {
      const inner = (entry as { ɵproviders: readonly (Provider | EnvironmentProviders)[] })
        .ɵproviders;
      result.push(...flattenProviders(inner));
    } else {
      result.push(entry);
    }
  }
  return result;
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

  it('does not register HttpClient at root', () => {
    const flatProviders = flattenProviders(appConfig.providers);
    const hasHttpClientProvider = flatProviders.some(
      (provider) =>
        provider === HttpClient ||
        (typeof provider === 'object' &&
          provider !== null &&
          'provide' in provider &&
          (provider as { provide: unknown }).provide === HttpClient),
    );
    expect(hasHttpClientProvider).toBe(false);

    const appConfigSource = readFileSync(APP_CONFIG_FILE, 'utf8');
    expect(appConfigSource).not.toContain('@angular/common/http');
    expect(appConfigSource).not.toContain('provideHttpClient');
  });

  it('lazily loads the home route without an eager component', () => {
    const router = TestBed.inject(Router);
    const homeRoute = router.config.find((route) => route.path === '');

    expect(homeRoute).toBeDefined();
    expect(homeRoute?.component).toBeUndefined();
    expect(typeof homeRoute?.loadComponent).toBe('function');
  });

  it('lazily loads the bairros feature routes via loadChildren', async () => {
    const router = TestBed.inject(Router);
    const bairrosRoute = router.config.find((route) => route.path === 'bairros');

    expect(bairrosRoute).toBeDefined();
    expect(bairrosRoute?.component).toBeUndefined();
    expect(bairrosRoute?.loadComponent).toBeUndefined();
    expect(typeof bairrosRoute?.loadChildren).toBe('function');

    const loaded = (await bairrosRoute?.loadChildren?.()) as Routes;
    expect(Array.isArray(loaded)).toBe(true);
    expect(loaded.map((route) => route.path)).toEqual(['', ':slug']);
    for (const childRoute of loaded) {
      expect(childRoute.component).toBeUndefined();
      expect(typeof childRoute.loadComponent).toBe('function');
    }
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

describe('buildTerracoSrcset', () => {
  it('builds comma-separated width-descriptor entries for images with registered variants', () => {
    expect(buildTerracoSrcset('/images/lancamentos/brumadinho-165/localizacao-prado.webp')).toBe(
      '/images/lancamentos/brumadinho-165/localizacao-prado-400w.webp 400w, ' +
        '/images/lancamentos/brumadinho-165/localizacao-prado-640w.webp 640w, ' +
        '/images/lancamentos/brumadinho-165/localizacao-prado-800w.webp 800w, ' +
        '/images/lancamentos/brumadinho-165/localizacao-prado-1200w.webp 1200w',
    );

    expect(buildTerracoSrcset('/images/lancamentos/prime-view/piscina.webp')).toBe(
      '/images/lancamentos/prime-view/piscina-400w.webp 400w, ' +
        '/images/lancamentos/prime-view/piscina-640w.webp 640w',
    );

    expect(buildTerracoSrcset('/images/lancamentos/horizon/cover.webp')).toBe(
      '/images/lancamentos/horizon/cover-400w.webp 400w',
    );
  });

  it('returns raw src when image has no generated variants, is unmapped, remote, or a prototype key', () => {
    expect(buildTerracoSrcset('/images/lancamentos/brumadinho-165/layout-01.webp')).toBe(
      '/images/lancamentos/brumadinho-165/layout-01.webp',
    );

    const unmappedLocal = '/images/lancamentos/unknown/missing.webp';
    expect(buildTerracoSrcset(unmappedLocal)).toBe(unmappedLocal);

    const remoteUrl = 'https://firebasestorage.googleapis.com/v0/b/terraco/o/gallery.webp';
    expect(buildTerracoSrcset(remoteUrl)).toBe(remoteUrl);

    expect(buildTerracoSrcset('toString')).toBe('toString');
  });
});
