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
import {
  GENERATED_IMAGE_INTRINSIC_WIDTHS,
  GENERATED_IMAGE_WIDTH_VARIANTS,
} from './image-variants.generated';

export const TERRACO_IMAGE_WIDTH_VARIANTS: Readonly<Record<string, readonly number[]>> =
  GENERATED_IMAGE_WIDTH_VARIANTS;

export const TERRACO_IMAGE_INTRINSIC_WIDTHS: Readonly<Record<string, number>> =
  GENERATED_IMAGE_INTRINSIC_WIDTHS;

export function buildResponsiveSrcset(src: string): string | undefined {
  if (!Object.hasOwn(TERRACO_IMAGE_WIDTH_VARIANTS, src)) {
    return undefined;
  }

  const variants = TERRACO_IMAGE_WIDTH_VARIANTS[src];
  if (!variants || variants.length === 0) {
    return undefined;
  }

  const intrinsicWidth = Object.hasOwn(TERRACO_IMAGE_INTRINSIC_WIDTHS, src)
    ? TERRACO_IMAGE_INTRINSIC_WIDTHS[src]
    : undefined;

  const widths = new Set<number>();
  for (const width of variants) {
    if (width > 0 && (intrinsicWidth === undefined || width < intrinsicWidth)) {
      widths.add(width);
    }
  }

  if (typeof intrinsicWidth === 'number' && Number.isFinite(intrinsicWidth) && intrinsicWidth > 0) {
    widths.add(intrinsicWidth);
  }

  if (widths.size === 0) {
    return undefined;
  }

  return Array.from(widths)
    .sort((a, b) => a - b)
    .map((width) => `${width}w`)
    .join(', ');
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
