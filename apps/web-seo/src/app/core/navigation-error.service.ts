import { Injectable, signal } from '@angular/core';

export interface NavigationErrorState {
  readonly url: string;
  readonly isChunkError: boolean;
}

const CHUNK_ERROR_PATTERNS = [
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
];

function extractErrorMessage(error: unknown): string {
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return `${error.name} ${error.message}`;
  }
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const name = typeof record['name'] === 'string' ? record['name'] : '';
    const message = typeof record['message'] === 'string' ? record['message'] : '';
    if (name || message) {
      return `${name} ${message}`.trim();
    }
  }
  return '';
}

export function isChunkLoadError(error: unknown): boolean {
  const text = extractErrorMessage(error);
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

@Injectable({ providedIn: 'root' })
export class NavigationErrorService {
  private readonly _error = signal<NavigationErrorState | null>(null);

  readonly error = this._error.asReadonly();

  report(url: string, error: unknown): void {
    const safeUrl = typeof url === 'string' && url.trim().length > 0 ? url : '/';
    this._error.set({
      url: safeUrl,
      isChunkError: isChunkLoadError(error),
    });
  }

  clear(): void {
    this._error.set(null);
  }
}
