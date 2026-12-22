import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  type ActivatedRouteSnapshot,
  type Params,
  type ViewTransitionInfo,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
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
import { ViewTransitionStateService } from './components/shared/view-transition.directive';

function serializeRouteTreeWithoutFragment(snapshot: ActivatedRouteSnapshot): string {
  const segments = snapshot.url
    .map((segment) => {
      const matrixParams = Object.keys(segment.parameters)
        .sort()
        .map((key) => `${key}=${segment.parameters[key]}`)
        .join(';');
      return matrixParams ? `${segment.path};${matrixParams}` : segment.path;
    })
    .join('/');
  const children = [...snapshot.children]
    .sort((a, b) => a.outlet.localeCompare(b.outlet))
    .map(serializeRouteTreeWithoutFragment)
    .join(',');
  return `${snapshot.outlet}:${segments}[${children}]`;
}

function serializeQueryParams(params: Params): string {
  return Object.keys(params)
    .sort()
    .map((key) => `${key}=${JSON.stringify(params[key])}`)
    .join('&');
}

export function isFragmentOnlyTransition(
  from: ActivatedRouteSnapshot,
  to: ActivatedRouteSnapshot,
): boolean {
  return (
    from.fragment !== to.fragment &&
    serializeRouteTreeWithoutFragment(from) === serializeRouteTreeWithoutFragment(to) &&
    serializeQueryParams(from.queryParams) === serializeQueryParams(to.queryParams)
  );
}

export function handleViewTransitionCreated({ transition, from, to }: ViewTransitionInfo): void {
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
  if (isFragmentOnlyTransition(from, to)) {
    transition.skipTransition();
    return;
  }
  transition.ready.catch(() => undefined);
  transition.finished.catch(() => undefined);
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: (info) => {
          handleViewTransitionCreated(info);
          inject(ViewTransitionStateService).trackTransition(info.transition);
        },
      }),
      withComponentInputBinding(),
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
