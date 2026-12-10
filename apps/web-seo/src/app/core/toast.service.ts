import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export const DEFAULT_TOAST_DURATION_MS = 3000;

export type ToastTone = 'success' | 'error';

export interface ToastMessage {
  readonly id: number;
  readonly message: string;
  readonly tone: ToastTone;
}

export interface ToastOptions {
  readonly tone?: ToastTone;
  readonly durationMs?: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly currentSignal = signal<ToastMessage | null>(null);
  readonly current = this.currentSignal.asReadonly();

  private dismissTimer: ReturnType<typeof setTimeout> | null = null;
  private nextId = 0;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearDismissTimer();
    });
  }

  show(message: string, options?: ToastOptions): void {
    if (!this.isBrowser) {
      return;
    }

    const normalized = message.trim();
    if (!normalized) {
      return;
    }

    const tone = options?.tone ?? 'success';
    const durationMs = Math.max(0, options?.durationMs ?? DEFAULT_TOAST_DURATION_MS);

    this.clearDismissTimer();
    this.nextId += 1;
    this.currentSignal.set({
      id: this.nextId,
      message: normalized,
      tone,
    });

    if (durationMs > 0) {
      this.dismissTimer = setTimeout(() => {
        this.dismissTimer = null;
        this.currentSignal.set(null);
      }, durationMs);
    }
  }

  success(message: string, durationMs = DEFAULT_TOAST_DURATION_MS): void {
    this.show(message, { tone: 'success', durationMs });
  }

  error(message: string, durationMs = DEFAULT_TOAST_DURATION_MS): void {
    this.show(message, { tone: 'error', durationMs });
  }

  dismiss(): void {
    if (!this.isBrowser) {
      return;
    }

    this.clearDismissTimer();
    this.currentSignal.set(null);
  }

  private clearDismissTimer(): void {
    if (this.dismissTimer !== null) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
  }
}
