import { describe, expect, it, vi } from 'vitest';
import { TtlSingleFlightCache } from './server-ttl-cache';

describe('TtlSingleFlightCache', () => {
  it('serves fresh cached values before TTL boundary and refreshes at exact TTL boundary', async () => {
    let currentTime = 1_000;
    const now = () => currentTime;
    const cache = new TtlSingleFlightCache<string>();
    const loader = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('v1')
      .mockResolvedValueOnce('v2');

    await expect(cache.getOrLoad('k', loader, { ttlMs: 5_000, now })).resolves.toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(cache.size).toBe(1);

    // Still fresh 1ms before expiry.
    currentTime = 5_999;
    await expect(cache.getOrLoad('k', loader, { ttlMs: 5_000, now })).resolves.toBe('v1');
    expect(loader).toHaveBeenCalledTimes(1);

    // Expired at exact boundary (expiresAt === currentTime).
    currentTime = 6_000;
    expect(cache.get('k', now)).toBeUndefined();
    expect(cache.size).toBe(0);

    await expect(cache.getOrLoad('k', loader, { ttlMs: 5_000, now })).resolves.toBe('v2');
    expect(loader).toHaveBeenCalledTimes(2);
    expect(cache.size).toBe(1);
  });

  it('caches undefined values without re-invoking loader within TTL', async () => {
    let currentTime = 500;
    const now = () => currentTime;
    const cache = new TtlSingleFlightCache<string | undefined>();
    const loader = vi.fn<() => Promise<string | undefined>>().mockResolvedValue(undefined);

    await expect(
      cache.getOrLoad('missing', loader, { ttlMs: 1_000, now }),
    ).resolves.toBeUndefined();
    currentTime = 1_000;
    await expect(
      cache.getOrLoad('missing', loader, { ttlMs: 1_000, now }),
    ).resolves.toBeUndefined();

    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('skips cache reads and writes when ttlMs <= 0 while keeping single-flight coalescing active', async () => {
    let resolveLoad!: (value: string) => void;
    const loader = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveLoad = resolve;
          }),
      )
      .mockResolvedValueOnce('second-call')
      .mockResolvedValueOnce('negative-ttl');

    const cache = new TtlSingleFlightCache<string>();
    // Pre-seed cache to verify ttlMs <= 0 bypasses existing cached entries too.
    cache.set('k', 'pre-seeded', 60_000);

    const p1 = cache.getOrLoad('k', loader, { ttlMs: 0 });
    const p2 = cache.getOrLoad('k', loader, { ttlMs: 0 });
    expect(loader).toHaveBeenCalledTimes(1);

    resolveLoad('coalesced');
    await expect(Promise.all([p1, p2])).resolves.toEqual(['coalesced', 'coalesced']);

    // Nothing new was written for ttlMs === 0, so a subsequent ttlMs === 0 call invokes loader again.
    await expect(cache.getOrLoad('k', loader, { ttlMs: 0 })).resolves.toBe('second-call');
    expect(loader).toHaveBeenCalledTimes(2);

    // Negative TTL also bypasses cache reads and writes.
    await expect(cache.getOrLoad('k', loader, { ttlMs: -100 })).resolves.toBe('negative-ttl');
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('coalesces concurrent loads per key while keeping distinct keys independent', async () => {
    let resolveA!: (value: string) => void;
    let resolveB!: (value: string) => void;
    const loaderA = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveA = resolve;
        }),
    );
    const loaderB = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveB = resolve;
        }),
    );

    const cache = new TtlSingleFlightCache<string>();
    const aCalls = Array.from({ length: 5 }, () =>
      cache.getOrLoad('a', loaderA, { ttlMs: 10_000 }),
    );
    const bCalls = Array.from({ length: 3 }, () =>
      cache.getOrLoad('b', loaderB, { ttlMs: 10_000 }),
    );

    expect(loaderA).toHaveBeenCalledTimes(1);
    expect(loaderB).toHaveBeenCalledTimes(1);

    resolveA('value-a');
    resolveB('value-b');

    await expect(Promise.all(aCalls)).resolves.toEqual([
      'value-a',
      'value-a',
      'value-a',
      'value-a',
      'value-a',
    ]);
    await expect(Promise.all(bCalls)).resolves.toEqual(['value-b', 'value-b', 'value-b']);
  });

  it('recovers cleanly after rejected promises and synchronous loader throws without caching errors', async () => {
    const cache = new TtlSingleFlightCache<string>();
    const failingLoader = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('upstream failed'))
      .mockImplementationOnce(() => {
        throw new Error('sync failure');
      })
      .mockResolvedValueOnce('recovered');

    await expect(cache.getOrLoad('k', failingLoader, { ttlMs: 10_000 })).rejects.toThrow(
      'upstream failed',
    );
    expect(cache.size).toBe(0);

    await expect(cache.getOrLoad('k', failingLoader, { ttlMs: 10_000 })).rejects.toThrow(
      'sync failure',
    );
    expect(cache.size).toBe(0);

    await expect(cache.getOrLoad('k', failingLoader, { ttlMs: 10_000 })).resolves.toBe('recovered');
    expect(cache.size).toBe(1);
    expect(failingLoader).toHaveBeenCalledTimes(3);
  });

  it('enforces maxEntries with FIFO eviction and refreshes insertion order on overwrite', async () => {
    const now = () => 1_000;
    const cache = new TtlSingleFlightCache<string>({ maxEntries: 3 });

    cache.set('a', 'A1', 10_000, { now });
    cache.set('b', 'B1', 10_000, { now });
    cache.set('c', 'C1', 10_000, { now });
    expect(cache.size).toBe(3);

    // Overwriting 'a' refreshes its insertion order so 'b' becomes oldest.
    cache.set('a', 'A2', 10_000, { now });
    expect(cache.size).toBe(3);

    // Inserting 'd' evicts oldest ('b') while keeping 'c', 'a', 'd'.
    cache.set('d', 'D1', 10_000, { now });
    expect(cache.size).toBe(3);
    expect(cache.get('b', now)).toBeUndefined();
    expect(cache.get('a', now)).toBe('A2');
    expect(cache.get('c', now)).toBe('C1');
    expect(cache.get('d', now)).toBe('D1');
  });

  it('prevents stale in-flight writes after clear() and preserves newer in-flight promises', async () => {
    let resolveStale!: (value: string) => void;
    let resolveFresh!: (value: string) => void;
    const onCacheWrite = vi.fn();
    const loader = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveStale = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveFresh = resolve;
          }),
      );

    const cache = new TtlSingleFlightCache<string>();

    const stalePromise = cache.getOrLoad('k', loader, { ttlMs: 10_000, onCacheWrite });
    cache.clear();

    // Start a post-clear in-flight load for the same key before the stale request finishes.
    const freshPromise1 = cache.getOrLoad('k', loader, { ttlMs: 10_000, onCacheWrite });
    expect(loader).toHaveBeenCalledTimes(2);

    // Resolving the stale load must NOT populate the cache, invoke onCacheWrite, or clear freshPromise1's in-flight slot.
    resolveStale('stale');
    await expect(stalePromise).resolves.toBe('stale');
    expect(cache.size).toBe(0);
    expect(onCacheWrite).not.toHaveBeenCalled();

    // Concurrent caller while freshPromise1 is still pending must coalesce with freshPromise1 (not start a 3rd load).
    const freshPromise2 = cache.getOrLoad('k', loader, { ttlMs: 10_000, onCacheWrite });
    expect(loader).toHaveBeenCalledTimes(2);

    resolveFresh('fresh');
    await expect(Promise.all([freshPromise1, freshPromise2])).resolves.toEqual(['fresh', 'fresh']);
    expect(cache.get('k')).toBe('fresh');
    expect(onCacheWrite).toHaveBeenCalledTimes(1);
  });
});
