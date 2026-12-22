import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export const STORAGE_KEY = 'terraco:favoritos';
export const FAVORITES_EVENT = 'terraco-favorites-change';

@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly comparatorOpenTrigger = signal(0);
  private readonly lastClearedSnapshot = signal<string[] | null>(null);
  private lastComparatorOpener: HTMLElement | null = null;

  readonly favorites = signal<string[]>([]);
  readonly comparatorOpenRequest = this.comparatorOpenTrigger.asReadonly();
  readonly lastCleared = this.lastClearedSnapshot.asReadonly();
  readonly canUndoClear = computed(() => (this.lastClearedSnapshot()?.length ?? 0) > 0);

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    this.favorites.set(this.readSnapshot());

    const handleStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === STORAGE_KEY) {
        const snapshot = this.readSnapshot();
        this.favorites.set(snapshot);
        if (snapshot.length > 0) {
          this.lastClearedSnapshot.set(null);
        }
      }
    };

    const handleCustomChange = (): void => {
      const snapshot = this.readSnapshot();
      this.favorites.set(snapshot);
      if (snapshot.length > 0) {
        this.lastClearedSnapshot.set(null);
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(FAVORITES_EVENT, handleCustomChange);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(FAVORITES_EVENT, handleCustomChange);
    });
  }

  isFavorited(slug: string): boolean {
    return this.favorites().includes(slug);
  }

  requestComparatorOpen(opener?: HTMLElement | null): void {
    if (this.favorites().length === 0) {
      return;
    }

    this.lastComparatorOpener = opener ?? null;
    this.comparatorOpenTrigger.update((count) => count + 1);
  }

  consumeComparatorOpener(): HTMLElement | null {
    const opener = this.lastComparatorOpener;
    this.lastComparatorOpener = null;
    return opener;
  }

  toggle(slug: string): void {
    if (!this.isBrowser) {
      return;
    }

    const current = this.readSnapshot();
    const isAdding = !current.includes(slug);
    const next = isAdding ? [...current, slug] : current.filter((item) => item !== slug);

    if (isAdding) {
      this.lastClearedSnapshot.set(null);
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode write errors
    }

    this.favorites.set(next);
    window.dispatchEvent(new Event(FAVORITES_EVENT));
  }

  /**
   * Non-destructively merges incoming launch slugs into local favorites,
   * preserving existing items and order. Returns the number of newly added slugs.
   */
  merge(slugs: readonly string[]): number {
    if (!this.isBrowser || slugs.length === 0) {
      return 0;
    }

    const current = this.readSnapshot();
    const existing = new Set(current);
    const additions: string[] = [];

    for (const rawSlug of slugs) {
      const slug = rawSlug.trim();
      if (!slug || existing.has(slug)) {
        continue;
      }
      existing.add(slug);
      additions.push(slug);
    }

    if (additions.length === 0) {
      return 0;
    }

    const next = [...current, ...additions];
    this.lastClearedSnapshot.set(null);

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode write errors
    }

    this.favorites.set(next);
    window.dispatchEvent(new Event(FAVORITES_EVENT));
    return additions.length;
  }

  clearAll(): void {
    if (!this.isBrowser) {
      return;
    }

    const stored = this.readSnapshot();
    const snapshot = stored.length > 0 ? stored : [...this.favorites()];
    this.lastClearedSnapshot.set(snapshot.length > 0 ? [...snapshot] : null);

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    } catch {
      // Ignore storage quota or private-mode write errors
    }

    this.favorites.set([]);
    window.dispatchEvent(new Event(FAVORITES_EVENT));
  }

  restoreLastCleared(): boolean {
    if (!this.isBrowser) {
      return false;
    }

    const snapshot = this.lastClearedSnapshot();
    if (!snapshot || snapshot.length === 0) {
      return false;
    }

    const restored = [...snapshot];
    this.lastClearedSnapshot.set(null);

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
    } catch {
      // Ignore storage quota or private-mode write errors
    }

    this.favorites.set(restored);
    window.dispatchEvent(new Event(FAVORITES_EVENT));
    return true;
  }

  clearUndoSnapshot(): void {
    this.lastClearedSnapshot.set(null);
  }

  private readSnapshot(): string[] {
    if (!this.isBrowser) {
      return [];
    }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }

      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : [];
    } catch {
      return [];
    }
  }
}
