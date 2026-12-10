interface CachedEntry<T> {
  readonly value: T;
  readonly expiresAt: number;
}

export interface TtlSingleFlightCacheOptions {
  /**
   * Optional maximum number of cached entries. When set to a positive integer,
   * inserting a new key beyond the limit evicts the oldest entry (FIFO), and
   * overwriting an existing key refreshes its insertion order.
   */
  readonly maxEntries?: number;
}

export interface TtlSingleFlightSetOptions {
  readonly now?: () => number;
  readonly maxEntries?: number;
}

export interface TtlSingleFlightLoadOptions<T> {
  readonly ttlMs: number;
  readonly now?: () => number;
  readonly maxEntries?: number;
  /**
   * Optional callback invoked only when a load result is committed to the cache
   * (i.e. `ttlMs > 0` and no `clear()` occurred while the load was in flight).
   */
  readonly onCacheWrite?: (value: T, expiresAt: number) => void;
}

/**
 * Server-only process-level TTL cache with per-key single-flight promise
 * coalescing, optional FIFO bounding, and generation-guarded invalidation.
 */
export class TtlSingleFlightCache<T> {
  private readonly entries = new Map<string, CachedEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly maxEntries: number | undefined;
  private generation = 0;

  constructor(options?: TtlSingleFlightCacheOptions) {
    this.maxEntries = options?.maxEntries;
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string, now: () => number = Date.now): T | undefined {
    const cached = this.entries.get(key);
    if (!cached) {
      return undefined;
    }
    if (cached.expiresAt > now()) {
      return cached.value;
    }
    this.entries.delete(key);
    return undefined;
  }

  set(key: string, value: T, ttlMs: number, options?: TtlSingleFlightSetOptions): void {
    if (ttlMs <= 0) {
      return;
    }
    const now = options?.now ?? Date.now;
    this.setWithExpiresAt(key, value, now() + ttlMs, options?.maxEntries);
  }

  setWithExpiresAt(key: string, value: T, expiresAt: number, maxEntriesOverride?: number): void {
    const limit = maxEntriesOverride ?? this.maxEntries;
    if (limit !== undefined && limit <= 0) {
      return;
    }

    if (this.entries.has(key)) {
      this.entries.delete(key);
    }

    if (limit !== undefined) {
      while (this.entries.size >= limit) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) {
          break;
        }
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, { value, expiresAt });
  }

  async getOrLoad(
    key: string,
    loader: () => Promise<T>,
    options: TtlSingleFlightLoadOptions<T>,
  ): Promise<T> {
    const ttlMs = options.ttlMs;
    const now = options.now ?? Date.now;

    if (ttlMs > 0) {
      const cached = this.entries.get(key);
      if (cached) {
        if (cached.expiresAt > now()) {
          return cached.value;
        }
        this.entries.delete(key);
      }
    }

    const existingInFlight = this.inFlight.get(key);
    if (existingInFlight) {
      return existingInFlight;
    }

    const startGeneration = this.generation;
    let loaderPromise: Promise<T>;
    try {
      loaderPromise = loader();
    } catch (error) {
      return Promise.reject(error);
    }

    const request = loaderPromise
      .then((value) => {
        if (ttlMs > 0 && this.generation === startGeneration) {
          const expiresAt = now() + ttlMs;
          this.setWithExpiresAt(key, value, expiresAt, options.maxEntries);
          options.onCacheWrite?.(value, expiresAt);
        }
        return value;
      })
      .finally(() => {
        if (this.inFlight.get(key) === request) {
          this.inFlight.delete(key);
        }
      });

    this.inFlight.set(key, request);
    return request;
  }

  clear(): void {
    this.generation += 1;
    this.entries.clear();
    this.inFlight.clear();
  }
}
