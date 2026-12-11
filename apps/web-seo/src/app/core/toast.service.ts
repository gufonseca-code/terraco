import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export const DEFAULT_TOAST_DURATION_MS = 4500;
export const DEFAULT_ERROR_TOAST_DURATION_MS = 6000;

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
  private timerStartedAt: number | null = null;
  private remainingMs = 0;
  private paused = false;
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
    const defaultDurationMs =
      tone === 'error' ? DEFAULT_ERROR_TOAST_DURATION_MS : DEFAULT_TOAST_DURATION_MS;
    const durationMs = Math.max(0, options?.durationMs ?? defaultDurationMs);

    this.resetTimerState();
    this.nextId += 1;
    this.currentSignal.set({
      id: this.nextId,
      message: normalized,
      tone,
    });

    if (durationMs > 0) {
      this.remainingMs = durationMs;
      this.scheduleDismiss(durationMs);
    }
  }

  success(message: string, durationMs = DEFAULT_TOAST_DURATION_MS): void {
    this.show(message, { tone: 'success', durationMs });
  }

  error(message: string, durationMs = DEFAULT_ERROR_TOAST_DURATION_MS): void {
    this.show(message, { tone: 'error', durationMs });
  }

  pause(): void {
    if (!this.isBrowser || !this.currentSignal() || this.paused || this.dismissTimer === null) {
      return;
    }

    const elapsedMs =
      this.timerStartedAt !== null ? Math.max(0, Date.now() - this.timerStartedAt) : 0;
    this.remainingMs = Math.max(0, this.remainingMs - elapsedMs);
    this.clearDismissTimer();
    this.timerStartedAt = null;
    this.paused = true;
  }

  resume(): void {
    if (!this.isBrowser || !this.currentSignal() || !this.paused) {
      return;
    }

    this.paused = false;
    if (this.remainingMs <= 0) {
      this.dismiss();
      return;
    }

    this.scheduleDismiss(this.remainingMs);
  }

  dismiss(): void {
    if (!this.isBrowser) {
      return;
    }

    this.resetTimerState();
    this.currentSignal.set(null);
  }

  private scheduleDismiss(delayMs: number): void {
    this.clearDismissTimer();
    this.timerStartedAt = Date.now();
    this.dismissTimer = setTimeout(() => {
      this.resetTimerState();
      this.currentSignal.set(null);
    }, delayMs);
  }

  private resetTimerState(): void {
    this.clearDismissTimer();
    this.timerStartedAt = null;
    this.remainingMs = 0;
    this.paused = false;
  }

  private clearDismissTimer(): void {
    if (this.dismissTimer !== null) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
  }
}
