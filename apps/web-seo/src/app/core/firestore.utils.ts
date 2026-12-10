export const FIRESTORE_READ_TIMEOUT_MS = 3500;
export const FIRESTORE_LIST_LIMIT = 200;

export class FirestoreTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`Firestore read timed out after ${timeoutMs}ms`);
    this.name = 'FirestoreTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export const SAFE_SLUG_PATTERN = /^[a-z0-9-]+$/;
export const MAX_SLUG_LENGTH = 128;

export function isValidSlug(slug: string): boolean {
  return (
    typeof slug === 'string' &&
    slug.length > 0 &&
    slug.length <= MAX_SLUG_LENGTH &&
    SAFE_SLUG_PATTERN.test(slug)
  );
}

export function normalizeSlug(slug: unknown): string | null {
  if (typeof slug !== 'string') {
    return null;
  }
  const normalized = slug.toLowerCase();
  return isValidSlug(normalized) ? normalized : null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isPublishedDocument(raw: unknown): boolean {
  return isRecord(raw) && raw['published'] === true;
}

export function isMissingIndexError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }

  const code = error['code'];
  if (code === 'failed-precondition' || code === 'FAILED_PRECONDITION' || code === 9) {
    return true;
  }

  const message = error['message'];
  return typeof message === 'string' && message.includes('FAILED_PRECONDITION');
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new FirestoreTimeoutError(timeoutMs));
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
    return value;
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
  return isNonEmptyString(remote) ? remote : (fallback ?? '');
}

export function pickValidArray<T>(
  remote: unknown,
  guard: (item: unknown) => item is T,
  fallback?: readonly T[],
): T[] {
  if (Array.isArray(remote)) {
    const valid = remote.filter(guard);
    if (valid.length > 0) {
      return valid;
    }
  }
  return fallback ? [...fallback] : [];
}
