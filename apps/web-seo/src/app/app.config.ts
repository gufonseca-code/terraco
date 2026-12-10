import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import {
  provideClientHydration,
  withEventReplay,
  withIncrementalHydration,
} from '@angular/platform-browser';
import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { routes } from './app.routes';
import { AnalyticsService } from './core/analytics.service';
import { FocusNavigationService } from './core/focus-navigation.service';
import { MetaPixelService } from './core/meta-pixel.service';
import { provideTerracoWebMcpTools } from './core/webmcp.providers';

export const TERRACO_IMAGE_WIDTH_VARIANTS: Readonly<Record<string, readonly number[]>> = {
  '/images/lancamentos/prime-view/cover.webp': [200, 400, 640],
  '/images/lancamentos/horizon/cover.webp': [200, 400],
  '/images/lancamentos/upside-square/cover.webp': [200, 400],
  '/images/lancamentos/brumadinho-165/cover.webp': [200, 400, 640],
  '/images/lancamentos/brumadinho-165/localizacao-prado.webp': [400, 640, 800],
  '/images/lancamentos/upside-square/piscina-vista-ampla.webp': [400, 640],
  '/images/lancamentos/prime-view/piscina.webp': [400, 640],
};

export function terracoImageLoader(config: ImageLoaderConfig): string {
  if (typeof config.width === 'number' && config.width > 0) {
    const variants = Object.hasOwn(TERRACO_IMAGE_WIDTH_VARIANTS, config.src)
      ? TERRACO_IMAGE_WIDTH_VARIANTS[config.src]
      : undefined;
    const requestedWidth = config.width;
    const matchedWidth = variants?.find((width) => width >= requestedWidth);
    if (matchedWidth !== undefined) {
      return config.src.replace(/\.webp$/, `-${matchedWidth}w.webp`);
    }
  }
  return config.src;
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withViewTransitions({
        onViewTransitionCreated: ({ transition }) => {
          if (typeof document !== 'undefined' && document.hidden) {
            transition.skipTransition();
            return;
          }
          if (
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ) {
            transition.skipTransition();
            return;
          }
          transition.ready.catch(() => undefined);
          transition.finished.catch(() => undefined);
          inject(FocusNavigationService).registerViewTransition(transition);
        },
      }),
      withComponentInputBinding(),
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'enabled',
      }),
    ),
    provideClientHydration(withEventReplay(), withIncrementalHydration()),
    provideHttpClient(withFetch()),
    {
      provide: IMAGE_LOADER,
      useValue: terracoImageLoader,
    },
    provideTerracoWebMcpTools(),
    provideAppInitializer(() => {
      inject(AnalyticsService);
      inject(MetaPixelService);
      inject(FocusNavigationService);
    }),
  ],
};
