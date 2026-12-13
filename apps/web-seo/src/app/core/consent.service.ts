import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';

export const CONSENT_STORAGE_KEY = 'terraco-consent';
export const CONSENT_DISMISSED_SESSION_KEY = 'terraco-consent-dismissed';

export type ConsentStatus = 'pending' | 'accepted' | 'declined';
export type PersistedConsentChoice = 'accepted' | 'declined';
export type ConsentBannerOpenSource = 'auto' | 'user';

export interface StoredConsent {
  readonly choice: PersistedConsentChoice;
  readonly timestamp: string;
}

@Injectable({ providedIn: 'root' })
export class ConsentService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private triggerElement: HTMLElement | null = null;

  /** Current LGPD measurement/marketing consent state. */
  readonly status = signal<ConsentStatus>('pending');

  /** Whether the visitor has explicitly accepted measurement/marketing cookies. */
  readonly hasAccepted = computed(() => this.status() === 'accepted');

  /** Controls visibility of the consent banner; starts false for SSR/hydration parity. */
  readonly bannerOpen = signal(false);

  /** Tracks whether the banner was opened automatically on load or explicitly by the user. */
  readonly bannerOpenSource = signal<ConsentBannerOpenSource>('auto');

  /** Monotonic counter incremented on explicit user-triggered opens to re-focus if already open. */
  readonly focusRequestId = signal(0);

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    afterNextRender(() => {
      this.syncFromStorage();
    });

    const handleStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === CONSENT_STORAGE_KEY) {
        this.syncFromStorage();
      }
    };

    window.addEventListener('storage', handleStorage);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('storage', handleStorage);
    });
  }

  /** Persists explicit consent and hides the banner. */
  accept(): void {
    this.persistChoice('accepted');
    this.clearSessionDismissal();
    this.status.set('accepted');
    this.bannerOpen.set(false);
  }

  /** Persists explicit refusal and hides the banner. */
  decline(): void {
    this.persistChoice('declined');
    this.clearSessionDismissal();
    this.status.set('declined');
    this.bannerOpen.set(false);
  }

  /** Closes the banner for the current browser session without changing an already-saved choice. */
  dismiss(): void {
    if (this.status() === 'pending') {
      this.persistSessionDismissal();
      this.status.set('declined');
    }
    this.bannerOpen.set(false);
  }

  /** Reopens the consent banner so the visitor can review or change their choice. */
  openBanner(trigger?: HTMLElement | null): void {
    this.triggerElement = trigger ?? null;
    this.bannerOpenSource.set('user');
    this.focusRequestId.update((count) => count + 1);
    this.bannerOpen.set(true);
  }

  /** Returns and clears the element that triggered the banner so focus can be restored on close. */
  consumeTriggerElement(): HTMLElement | null {
    const target = this.triggerElement;
    this.triggerElement = null;
    return target;
  }

  private syncFromStorage(): void {
    const stored = this.readStoredConsent();
    if (stored) {
      this.status.set(stored.choice);
      this.bannerOpen.set(false);
    } else if (this.isDismissedForSession()) {
      this.status.set('declined');
      this.bannerOpen.set(false);
    } else {
      this.status.set('pending');
      this.triggerElement = null;
      this.bannerOpenSource.set('auto');
      this.bannerOpen.set(true);
    }
  }

  private isDismissedForSession(): boolean {
    if (!this.isBrowser) {
      return false;
    }

    try {
      return window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  }

  private persistSessionDismissal(): void {
    if (!this.isBrowser) {
      return;
    }

    try {
      window.sessionStorage.setItem(CONSENT_DISMISSED_SESSION_KEY, '1');
    } catch {
      // Ignore storage quota or private-mode write errors
    }
  }

  private clearSessionDismissal(): void {
    if (!this.isBrowser) {
      return;
    }

    try {
      window.sessionStorage.removeItem(CONSENT_DISMISSED_SESSION_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  private readStoredConsent(): StoredConsent | null {
    if (!this.isBrowser) {
      return null;
    }

    try {
      const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!raw) {
        return null;
      }

      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'choice' in parsed &&
        'timestamp' in parsed &&
        (parsed.choice === 'accepted' || parsed.choice === 'declined') &&
        typeof parsed.timestamp === 'string'
      ) {
        return {
          choice: parsed.choice,
          timestamp: parsed.timestamp,
        };
      }

      return null;
    } catch {
      return null;
    }
  }

  private persistChoice(choice: PersistedConsentChoice): void {
    if (!this.isBrowser) {
      return;
    }

    const payload: StoredConsent = {
      choice,
      timestamp: new Date().toISOString(),
    };

    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private-mode write errors
    }
  }
}
