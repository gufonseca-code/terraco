import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  PreloadAllModules,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withPreloading,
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
import { MetaPixelService } from './core/meta-pixel.service';
import { NavigationErrorService } from './core/navigation-error.service';
import { provideTerracoWebMcpTools } from './core/webmcp.providers';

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
          transition.ready.catch(() => {});
          transition.finished.catch(() => {});
        },
      }),
      withComponentInputBinding(),
      withPreloading(PreloadAllModules),
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'enabled',
      }),
      withNavigationErrorHandler((error) => {
        inject(NavigationErrorService).report(error.url, error.error);
      }),
    ),
    provideClientHydration(withEventReplay(), withIncrementalHydration()),
    provideHttpClient(withFetch()),
    {
      provide: IMAGE_LOADER,
      useValue: (config: ImageLoaderConfig) => {
        if (
          config.width &&
          /^\/images\/lancamentos\/(prime-view|horizon|upside-square|brumadinho-165)\/cover\.webp$/.test(
            config.src,
          )
        ) {
          if (config.width <= 200) {
            return config.src.replace(/\/cover\.webp$/, '/cover-200w.webp');
          }
          if (config.width <= 400) {
            return config.src.replace(/\/cover\.webp$/, '/cover-400w.webp');
          }
          if (
            config.width <= 640 &&
            /^\/images\/lancamentos\/(prime-view|brumadinho-165)\/cover\.webp$/.test(config.src)
          ) {
            return config.src.replace(/\/cover\.webp$/, '/cover-640w.webp');
          }
        }
        return config.src;
      },
    },
    provideTerracoWebMcpTools(),
    provideAppInitializer(() => {
      inject(AnalyticsService);
      inject(MetaPixelService);
    }),
  ],
};
