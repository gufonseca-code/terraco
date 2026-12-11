import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export const DEFAULT_TOAST_DURATION_MS = 3000;
export const ACTION_TOAST_DURATION_MS = 6000;

export type ToastTone = 'success' | 'error';

export interface ToastAction {
  readonly label: string;
  readonly onAction: () => void;
}

export interface ToastMessage {
  readonly id: number;
  readonly message: string;
  readonly tone: ToastTone;
  readonly action?: ToastAction;
}

export interface ToastOptions {
  readonly tone?: ToastTone;
  readonly durationMs?: number;
  readonly action?: ToastAction;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly currentSignal = signal<ToastMessage | null>(null);
  readonly current = this.currentSignal.asReadonly();

  private readonly topLayerVersionSignal = signal(0);
  readonly topLayerVersion = this.topLayerVersionSignal.asReadonly();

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
    const rawAction = options?.action;
    const normalizedActionLabel = rawAction?.label.trim() ?? '';
    const action: ToastAction | undefined =
      rawAction && normalizedActionLabel && typeof rawAction.onAction === 'function'
        ? { label: normalizedActionLabel, onAction: rawAction.onAction }
        : undefined;
    const defaultDuration = action ? ACTION_TOAST_DURATION_MS : DEFAULT_TOAST_DURATION_MS;
    const durationMs = Math.max(0, options?.durationMs ?? defaultDuration);

    this.clearDismissTimer();
    this.nextId += 1;
    const nextToast: ToastMessage = action
      ? {
          id: this.nextId,
          message: normalized,
          tone,
          action,
        }
      : {
          id: this.nextId,
          message: normalized,
          tone,
        };
    this.currentSignal.set(nextToast);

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

  triggerAction(): void {
    if (!this.isBrowser) {
      return;
    }

    const current = this.currentSignal();
    const action = current?.action;
    if (!action) {
      return;
    }

    this.dismiss();
    action.onAction();
  }

  promoteActiveToTopLayer(): void {
    if (!this.isBrowser || !this.currentSignal()) {
      return;
    }

    this.topLayerVersionSignal.update((version) => version + 1);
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
