import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export const DEFAULT_ANNOUNCE_DEBOUNCE_MS = 350;

export interface LiveAnnounceOptions {
  readonly debounceMs?: number;
}

@Injectable({ providedIn: 'root' })
export class LiveAnnouncerService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly messageSignal = signal('');
  readonly message = this.messageSignal.asReadonly();

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private reannounceFrameId: number | null = null;
  private reannounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelPending();
    });
  }

  announce(message: string, options?: LiveAnnounceOptions): void {
    if (!this.isBrowser) {
      return;
    }

    const normalized = message.trim();
    if (!normalized) {
      return;
    }

    this.cancelPending();

    const debounceMs = Math.max(0, options?.debounceMs ?? 0);
    if (debounceMs > 0) {
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        this.commit(normalized);
      }, debounceMs);
      return;
    }

    this.commit(normalized);
  }

  announceDebounced(message: string, debounceMs = DEFAULT_ANNOUNCE_DEBOUNCE_MS): void {
    this.announce(message, { debounceMs });
  }

  clear(): void {
    if (!this.isBrowser) {
      return;
    }

    this.cancelPending();
    this.messageSignal.set('');
  }

  private commit(message: string): void {
    if (this.messageSignal() !== message) {
      this.messageSignal.set(message);
      return;
    }

    // Clear and re-apply across an animation frame so screen readers re-announce identical text.
    this.messageSignal.set('');
    if (typeof globalThis.requestAnimationFrame === 'function') {
      this.reannounceFrameId = globalThis.requestAnimationFrame(() => {
        this.reannounceFrameId = null;
        this.messageSignal.set(message);
      });
    } else {
      this.reannounceTimer = setTimeout(() => {
        this.reannounceTimer = null;
        this.messageSignal.set(message);
      }, 0);
    }
  }

  private cancelPending(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.reannounceFrameId !== null) {
      if (typeof globalThis.cancelAnimationFrame === 'function') {
        globalThis.cancelAnimationFrame(this.reannounceFrameId);
      }
      this.reannounceFrameId = null;
    }
    if (this.reannounceTimer !== null) {
      clearTimeout(this.reannounceTimer);
      this.reannounceTimer = null;
    }
  }
}
