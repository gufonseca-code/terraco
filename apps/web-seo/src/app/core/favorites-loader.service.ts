import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  Injector,
  PLATFORM_ID,
  PendingTasks,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { FavoritesService } from './favorites.service';
import { FAVORITES_EVENT, STORAGE_KEY } from './favorites.utils';

/**
 * Lightweight root coordinator that defers loading `FavoritesService` (and its
 * transitive `LancamentosService` catalog dependency) until the browser has
 * saved favorites in `localStorage`, receives a favorites change event, or
 * explicitly requests comparison hydration.
 */
@Injectable({ providedIn: 'root' })
export class FavoritesLoaderService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly pendingTasks = inject(PendingTasks);

  private readonly serviceSignal = signal<FavoritesService | null>(null);
  private loadPromise: Promise<FavoritesService | null> | null = null;
  private destroyed = false;

  readonly service = this.serviceSignal.asReadonly();
  readonly resolvedCount = computed(() => this.serviceSignal()?.resolvedFavorites().length ?? 0);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    if (this.hasStoredFavorites()) {
      void this.load();
    }

    const handleStorage = (event: StorageEvent): void => {
      if ((event.key === null || event.key === STORAGE_KEY) && this.hasStoredFavorites()) {
        void this.load();
      }
    };

    const handleFavoritesEvent = (): void => {
      void this.load();
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(FAVORITES_EVENT, handleFavoritesEvent);

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(FAVORITES_EVENT, handleFavoritesEvent);
    });
  }

  load(): Promise<FavoritesService | null> {
    const existing = this.serviceSignal();
    if (existing) {
      return Promise.resolve(existing);
    }
    if (this.destroyed) {
      return Promise.resolve(null);
    }
    if (!this.loadPromise) {
      const removeTask = this.pendingTasks.add();
      this.loadPromise = import('./favorites.service')
        .then(({ FavoritesService }) => {
          if (this.destroyed) {
            return null;
          }
          const instance = this.injector.get(FavoritesService);
          this.serviceSignal.set(instance);
          return instance;
        })
        .finally(removeTask);
    }
    return this.loadPromise;
  }

  openComparison(opener: HTMLElement | null): void {
    const loaded = this.serviceSignal();
    if (loaded) {
      loaded.pendingComparisonOpener.set(opener);
      loaded.pendingComparisonOpen.set(true);
      return;
    }
    void this.load().then((favoritesService) => {
      if (!favoritesService) {
        return;
      }
      favoritesService.pendingComparisonOpener.set(opener);
      favoritesService.pendingComparisonOpen.set(true);
    });
  }

  private hasStoredFavorites(): boolean {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return false;
      }
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.some((item) => typeof item === 'string');
    } catch {
      return false;
    }
  }
}
