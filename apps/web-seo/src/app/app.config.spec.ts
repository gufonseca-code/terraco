import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Component, type EnvironmentProviders, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PreloadAllModules, PreloadingStrategy, Router, type Routes } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appConfig, TERRACO_IMAGE_WIDTH_VARIANTS, terracoImageLoader } from './app.config';
import { FocusNavigationService } from './core/focus-navigation.service';

@Component({
  template: '',
})
class DummyRouteComponent {}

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

function resetViewTransitionInitialState(): void {
  for (const provider of flattenProviders(appConfig.providers)) {
    if (
      typeof provider === 'object' &&
      provider !== null &&
      'useValue' in provider &&
      typeof provider.useValue === 'object' &&
      provider.useValue !== null &&
      'skipNextTransition' in provider.useValue &&
      'skipInitialTransition' in provider.useValue
    ) {
      const options = provider.useValue as {
        skipNextTransition: boolean;
        skipInitialTransition?: boolean;
      };
      options.skipNextTransition = Boolean(options.skipInitialTransition);
    }
  }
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

  describe('view transitions', () => {
    let doc: Document;
    let originalStartViewTransition: PropertyDescriptor | undefined;
    let originalHidden: PropertyDescriptor | undefined;
    let originalMatchMedia: PropertyDescriptor | undefined;
    let skipTransitionMock: ReturnType<typeof vi.fn<() => void>>;
    let createdTransitions: ViewTransition[];
    let startViewTransitionMock: ReturnType<
      typeof vi.fn<(callback?: () => Promise<void> | void) => ViewTransition>
    >;

    beforeEach(() => {
      resetViewTransitionInitialState();
      doc = TestBed.inject(DOCUMENT);
      originalStartViewTransition = Object.getOwnPropertyDescriptor(doc, 'startViewTransition');
      originalHidden = Object.getOwnPropertyDescriptor(doc, 'hidden');
      originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

      skipTransitionMock = vi.fn<() => void>();
      createdTransitions = [];
      startViewTransitionMock = vi.fn<(callback?: () => Promise<void> | void) => ViewTransition>(
        (callback) => {
          const updateCallbackDone = Promise.resolve().then(() => callback?.());
          const transition = {
            finished: updateCallbackDone,
            ready: Promise.resolve(),
            updateCallbackDone,
            skipTransition: skipTransitionMock,
            types: new Set<string>(),
          } as unknown as ViewTransition;
          createdTransitions.push(transition);
          return transition;
        },
      );

      Object.defineProperty(doc, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: startViewTransitionMock,
      });
      Object.defineProperty(doc, 'hidden', {
        configurable: true,
        value: false,
      });
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        })),
      });
    });

    afterEach(() => {
      if (originalStartViewTransition) {
        Object.defineProperty(doc, 'startViewTransition', originalStartViewTransition);
      } else {
        delete (doc as unknown as Record<string, unknown>)['startViewTransition'];
      }

      if (originalHidden) {
        Object.defineProperty(doc, 'hidden', originalHidden);
      } else {
        delete (doc as unknown as Record<string, unknown>)['hidden'];
      }

      if (originalMatchMedia) {
        Object.defineProperty(window, 'matchMedia', originalMatchMedia);
      } else {
        delete (window as unknown as Record<string, unknown>)['matchMedia'];
      }

      resetViewTransitionInitialState();
    });

    function setupDummyRoutes(): Router {
      const router = TestBed.inject(Router);
      router.resetConfig([
        { path: 'inicio', component: DummyRouteComponent },
        { path: 'destino', component: DummyRouteComponent },
      ]);
      return router;
    }

    it('skips document.startViewTransition() on initial navigation', async () => {
      const router = setupDummyRoutes();
      const focusNav = TestBed.inject(FocusNavigationService);
      const registerSpy = vi.spyOn(focusNav, 'registerViewTransition');

      await router.navigateByUrl('/inicio');

      expect(startViewTransitionMock).not.toHaveBeenCalled();
      expect(registerSpy).not.toHaveBeenCalled();
    });

    it('calls document.startViewTransition() and registers with FocusNavigationService on subsequent SPA navigations', async () => {
      const router = setupDummyRoutes();
      const focusNav = TestBed.inject(FocusNavigationService);
      const registerSpy = vi.spyOn(focusNav, 'registerViewTransition');

      await router.navigateByUrl('/inicio');
      expect(startViewTransitionMock).not.toHaveBeenCalled();

      await router.navigateByUrl('/destino');

      expect(startViewTransitionMock).toHaveBeenCalledTimes(1);
      expect(skipTransitionMock).not.toHaveBeenCalled();
      expect(createdTransitions).toHaveLength(1);
      expect(registerSpy).toHaveBeenCalledTimes(1);
      expect(registerSpy).toHaveBeenCalledWith(createdTransitions[0]);
    });

    it('skips subsequent view transitions when document.hidden is true', async () => {
      const router = setupDummyRoutes();
      const focusNav = TestBed.inject(FocusNavigationService);
      const registerSpy = vi.spyOn(focusNav, 'registerViewTransition');

      await router.navigateByUrl('/inicio');

      Object.defineProperty(doc, 'hidden', {
        configurable: true,
        value: true,
      });

      await router.navigateByUrl('/destino');

      expect(startViewTransitionMock).toHaveBeenCalledTimes(1);
      expect(skipTransitionMock).toHaveBeenCalledTimes(1);
      expect(registerSpy).not.toHaveBeenCalled();
    });

    it('skips subsequent view transitions when prefers-reduced-motion is enabled', async () => {
      const router = setupDummyRoutes();
      const focusNav = TestBed.inject(FocusNavigationService);
      const registerSpy = vi.spyOn(focusNav, 'registerViewTransition');

      await router.navigateByUrl('/inicio');

      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn((query: string) => ({
          matches: query === '(prefers-reduced-motion: reduce)',
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        })),
      });

      await router.navigateByUrl('/destino');

      expect(startViewTransitionMock).toHaveBeenCalledTimes(1);
      expect(skipTransitionMock).toHaveBeenCalledTimes(1);
      expect(registerSpy).not.toHaveBeenCalled();
    });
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
