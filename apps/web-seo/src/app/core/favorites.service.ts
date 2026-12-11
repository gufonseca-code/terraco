import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
import { LancamentosService } from './lancamentos.service';
import { SITE_URL } from './site.config';

export const STORAGE_KEY = 'terraco:favoritos';
export const FAVORITES_EVENT = 'terraco-favorites-change';
export const COMPARISON_QUERY_PARAM = 'comparar';
export const MAX_COMPARISON_SLUGS = 6;

export function parseComparisonParam(
  raw: string | null | undefined,
  maxItems: number = MAX_COMPARISON_SLUGS,
): string[] {
  if (!raw) {
    return [];
  }

  const limit = Math.max(0, maxItems);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(',')) {
    const slug = part.trim();
    if (!slug || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    result.push(slug);
    if (result.length >= limit) {
      break;
    }
  }

  return result;
}

@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly internalEvents = new WeakSet<Event>();

  readonly favorites = signal<string[]>([]);
  readonly pendingComparisonOpen = signal(false);
  readonly pendingComparisonOpener = signal<HTMLElement | null>(null);

  readonly resolvedFavorites = computed<readonly (Lancamento | LancamentoSummary)[]>(() => {
    const rawFavorites = this.favorites();
    if (rawFavorites.length === 0) {
      return [];
    }

    const bySlug = new Map(
      this.lancamentosService.lancamentos().map((launch) => [launch.slug, launch]),
    );

    const matched: (Lancamento | LancamentoSummary)[] = [];
    const seen = new Set<string>();
    for (const slug of rawFavorites) {
      if (seen.has(slug)) {
        continue;
      }
      const launch =
        typeof this.lancamentosService.getBySlug === 'function'
          ? (this.lancamentosService.getBySlug(slug) ?? bySlug.get(slug))
          : bySlug.get(slug);
      if (launch) {
        seen.add(slug);
        matched.push(launch);
      }
    }
    return matched;
  });

  readonly resolvedFavoriteSlugs = computed<readonly string[]>(() =>
    this.resolvedFavorites().map((launch) => launch.slug),
  );

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    this.favorites.set(this.readSnapshot());

    effect(() => {
      if (this.favorites().length === 0) {
        return;
      }

      untracked(() => {
        if (
          this.lancamentosService.lancamentos().length === 0 &&
          typeof this.lancamentosService.loadLancamentos === 'function'
        ) {
          void this.lancamentosService.loadLancamentos().catch(() => undefined);
        }
      });
    });

    const handleStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === STORAGE_KEY) {
        this.favorites.set(this.readSnapshot());
      }
    };

    const handleCustomChange = (event: Event): void => {
      if (this.internalEvents.has(event)) {
        return;
      }

      this.favorites.set(this.readSnapshot());
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(FAVORITES_EVENT, handleCustomChange);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(FAVORITES_EVENT, handleCustomChange);
    });
  }

  parseComparisonParam(
    raw: string | null | undefined,
    maxItems: number = MAX_COMPARISON_SLUGS,
  ): string[] {
    return parseComparisonParam(raw, maxItems);
  }

  isFavorited(slug: string): boolean {
    return this.favorites().includes(slug);
  }

  toggle(slug: string): void {
    if (!this.isBrowser) {
      return;
    }

    const current = this.favorites();
    const next = current.includes(slug)
      ? current.filter((item) => item !== slug)
      : [...current, slug];

    this.persistFavorites(next);
  }

  addMany(slugs: readonly string[]): string[] {
    if (!this.isBrowser) {
      return [];
    }

    const current = this.favorites();
    const existing = new Set(current);
    const added: string[] = [];

    for (const rawSlug of slugs) {
      const slug = rawSlug.trim();
      if (!slug || existing.has(slug)) {
        continue;
      }
      existing.add(slug);
      added.push(slug);
    }

    if (added.length === 0) {
      return current;
    }

    const next = [...current, ...added];
    this.persistFavorites(next);
    return next;
  }

  buildComparisonUrl(slugs: readonly string[] = this.favorites(), baseUrl?: string): string {
    const normalized: string[] = [];
    const seen = new Set<string>();

    for (const rawSlug of slugs) {
      const slug = rawSlug.trim();
      if (!slug || seen.has(slug)) {
        continue;
      }
      seen.add(slug);
      normalized.push(slug);
      if (normalized.length >= MAX_COMPARISON_SLUGS) {
        break;
      }
    }

    const origin = this.resolveOrigin(baseUrl);
    if (normalized.length === 0) {
      return `${origin}/lancamentos`;
    }

    const encoded = normalized.map((slug) => encodeURIComponent(slug)).join(',');
    return `${origin}/comparar?${COMPARISON_QUERY_PARAM}=${encoded}`;
  }

  clear(): void {
    if (!this.isBrowser) {
      return;
    }

    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage quota or private-mode write errors
    }

    this.favorites.set([]);
    this.dispatchChange();
  }

  restore(slugs: readonly string[]): void {
    if (!this.isBrowser) {
      return;
    }

    const normalized: string[] = [];
    const seen = new Set<string>();
    for (const rawSlug of slugs) {
      const slug = rawSlug.trim();
      if (!slug || seen.has(slug)) {
        continue;
      }
      seen.add(slug);
      normalized.push(slug);
    }

    if (normalized.length === 0) {
      this.clear();
      return;
    }

    this.persistFavorites(normalized);
  }

  private persistFavorites(next: string[]): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode write errors
    }

    this.favorites.set(next);
    this.dispatchChange();
  }

  private resolveOrigin(baseUrl?: string): string {
    if (baseUrl?.trim()) {
      return baseUrl.trim().replace(/\/+$/, '');
    }

    if (
      this.isBrowser &&
      typeof window !== 'undefined' &&
      window.location?.origin &&
      window.location.origin !== 'null'
    ) {
      return window.location.origin.replace(/\/+$/, '');
    }

    return SITE_URL.replace(/\/+$/, '');
  }

  private dispatchChange(): void {
    const event = new Event(FAVORITES_EVENT);
    this.internalEvents.add(event);
    window.dispatchEvent(event);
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
