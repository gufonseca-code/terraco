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
import { routes } from './app.routes';
import { AnalyticsService } from './core/analytics.service';
import { FocusNavigationService } from './core/focus-navigation.service';
import { MetaPixelService } from './core/meta-pixel.service';
import { prefersReducedMotion } from './core/motion.utils';
import { provideTerracoWebMcpTools } from './core/webmcp.providers';
import { GENERATED_IMAGE_WIDTH_VARIANTS } from './image-variants.generated';

export const TERRACO_IMAGE_WIDTH_VARIANTS: Readonly<Record<string, readonly number[]>> =
  GENERATED_IMAGE_WIDTH_VARIANTS;

export const BAIRRO_HERO_IMAGE_SIZES =
  '(max-width: 639px) 320px, (max-width: 1023px) calc(100vw - 48px), (max-width: 1280px) calc(100vw - 64px), 1216px';

export const BAIRRO_CARD_IMAGE_SIZES =
  '(max-width: 767px) 320px, (max-width: 1023px) calc(100vw - 48px), 480px';

export const LAUNCH_CARD_DEFAULT_SIZES = '(max-width: 767px) 320px, (max-width: 1023px) 50vw, 33vw';

export function terracoImageSrcset(src: string): string | undefined {
  const variants = Object.hasOwn(TERRACO_IMAGE_WIDTH_VARIANTS, src)
    ? TERRACO_IMAGE_WIDTH_VARIANTS[src]
    : undefined;
  if (!variants || variants.length === 0) {
    return undefined;
  }
  return variants.map((width) => `${width}w`).join(', ');
}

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
          if (prefersReducedMotion()) {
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
