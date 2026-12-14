export const FIRESTORE_READ_TIMEOUT_MS = 3500;

export interface CatalogRecord {
  slug: string;
  published?: boolean;
  order?: number;
}

export function filterAndSortPublished<T extends Pick<CatalogRecord, 'published' | 'order'>>(
  items: readonly T[],
): T[] {
  return items
    .filter((item) => item.published !== false)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

export function mergeCatalogBySlug<T extends CatalogRecord>(
  initialData: readonly T[],
  remoteItems: readonly T[],
): T[] {
  const mergedBySlug = new Map<string, T>();
  for (const fallbackItem of initialData) {
    if (fallbackItem.published !== false) {
      mergedBySlug.set(fallbackItem.slug, fallbackItem);
    }
  }
  for (const remoteItem of remoteItems) {
    mergedBySlug.set(remoteItem.slug, remoteItem);
  }
  const merged = Array.from(mergedBySlug.values()).sort(
    (a, b) => (a.order ?? 999) - (b.order ?? 999),
  );
  return merged.length > 0 ? merged : [...initialData];
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Firestore read timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function serializeTimestamp(value: unknown): string | null | undefined {
  if (value === null || value === undefined) {
    return value as null | undefined;
  }
  if (typeof value === 'string') {
    return value;
  }
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export function pickNonEmptyString(remote: unknown, fallback?: string): string {
  return typeof remote === 'string' && remote.trim().length > 0 ? remote : (fallback ?? '');
}

export function pickNonEmptyArray<T>(remote: unknown, fallback?: T[]): T[] {
  return Array.isArray(remote) && remote.length > 0 ? (remote as T[]) : (fallback ?? []);
}

export function isFirestorePermissionDenied(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = (error as { code?: unknown }).code;
  return code === 'permission-denied' || code === 'firestore/permission-denied';
}
