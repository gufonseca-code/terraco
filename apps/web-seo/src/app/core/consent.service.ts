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

export type ConsentStatus = 'pending' | 'accepted' | 'declined';
export type PersistedConsentChoice = 'accepted' | 'declined';

export const CONSENT_STATUS_LABELS: Readonly<Record<ConsentStatus, string>> = {
  accepted: 'Aceito',
  declined: 'Recusado',
  pending: 'Não definido',
};

export interface StoredConsent {
  readonly choice: PersistedConsentChoice;
  readonly timestamp: string;
}

@Injectable({ providedIn: 'root' })
export class ConsentService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  /** Current LGPD measurement/marketing consent state. */
  readonly status = signal<ConsentStatus>('pending');

  /** Localized Portuguese label describing the current consent state. */
  readonly statusLabel = computed(() => CONSENT_STATUS_LABELS[this.status()]);

  /** Whether the visitor has explicitly accepted measurement/marketing cookies. */
  readonly hasAccepted = computed(() => this.status() === 'accepted');

  /** Controls visibility of the consent banner; starts false for SSR/hydration parity. */
  readonly bannerOpen = signal(false);

  /** Whether the current banner opening was triggered by an explicit user action (e.g. Footer Cookies). */
  readonly bannerOpenedByUser = signal(false);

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
    this.status.set('accepted');
    this.bannerOpenedByUser.set(false);
    this.bannerOpen.set(false);
  }

  /** Persists explicit refusal and hides the banner. */
  decline(): void {
    this.persistChoice('declined');
    this.status.set('declined');
    this.bannerOpenedByUser.set(false);
    this.bannerOpen.set(false);
  }

  /** Closes the banner, persisting refusal on first visit while preserving any prior choice. */
  dismiss(): void {
    if (this.status() === 'pending') {
      this.persistChoice('declined');
      this.status.set('declined');
    }
    this.bannerOpenedByUser.set(false);
    this.bannerOpen.set(false);
  }

  /** Reopens the consent banner so the visitor can review or change their choice. */
  openBanner(): void {
    this.bannerOpenedByUser.set(true);
    this.bannerOpen.set(true);
  }

  private syncFromStorage(): void {
    const stored = this.readStoredConsent();
    if (stored) {
      this.status.set(stored.choice);
      this.bannerOpenedByUser.set(false);
      this.bannerOpen.set(false);
    } else {
      this.status.set('pending');
      this.bannerOpenedByUser.set(false);
      this.bannerOpen.set(true);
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
