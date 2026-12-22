import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

export type FixedBannerId = 'consent' | 'navigation-error';

const BOTTOM_BANNER_HEIGHT_VAR = '--terraco-bottom-banner-height';
const CONSENT_BANNER_HEIGHT_VAR = '--terraco-consent-banner-height';

@Injectable({ providedIn: 'root' })
export class FixedBannerOffsetService {
  private readonly document = inject(DOCUMENT);
  private readonly activeHeights = new Map<FixedBannerId, number>();
  private lastBottomBannerHeight: number | null = null;
  private lastConsentBannerHeight: number | null = null;

  /**
   * Observes a mounted fixed bottom banner container and keeps root CSS custom properties
   * (`--terraco-bottom-banner-height` and `--terraco-consent-banner-height`) synchronized.
   * Returns a cleanup callback to disconnect observation and clear the banner's height.
   */
  observeBanner(id: FixedBannerId, container: HTMLElement): () => void {
    let cleanedUp = false;

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        const entry = entries.at(-1);
        if (!entry) {
          return;
        }

        const borderBoxHeight = entry.borderBoxSize?.[0]?.blockSize;
        const rawHeight =
          typeof borderBoxHeight === 'number'
            ? borderBoxHeight
            : typeof entry.contentRect?.height === 'number'
              ? entry.contentRect.height
              : container.getBoundingClientRect().height;

        this.setBannerHeight(id, rawHeight);
      });

      observer.observe(container);

      return () => {
        if (cleanedUp) {
          return;
        }
        cleanedUp = true;
        observer.disconnect();
        this.clearBanner(id);
      };
    }

    this.setBannerHeight(id, container.getBoundingClientRect().height);

    return () => {
      if (cleanedUp) {
        return;
      }
      cleanedUp = true;
      this.clearBanner(id);
    };
  }

  /** Removes a banner's height contribution and updates root CSS custom properties. */
  clearBanner(id: FixedBannerId): void {
    if (!this.activeHeights.delete(id)) {
      return;
    }

    this.syncCssVariables();
  }

  private setBannerHeight(id: FixedBannerId, rawHeight: number): void {
    const height = Math.ceil(rawHeight);
    if (!Number.isFinite(height) || height <= 0) {
      return;
    }

    if (this.activeHeights.get(id) === height) {
      return;
    }

    this.activeHeights.set(id, height);
    this.syncCssVariables();
  }

  private syncCssVariables(): void {
    const rootStyle = this.document?.documentElement?.style;
    if (!rootStyle) {
      return;
    }

    let maxHeight: number | null = null;
    for (const height of this.activeHeights.values()) {
      if (maxHeight === null || height > maxHeight) {
        maxHeight = height;
      }
    }

    if (maxHeight !== this.lastBottomBannerHeight) {
      if (maxHeight === null) {
        rootStyle.removeProperty(BOTTOM_BANNER_HEIGHT_VAR);
      } else {
        rootStyle.setProperty(BOTTOM_BANNER_HEIGHT_VAR, `${maxHeight}px`);
      }
      this.lastBottomBannerHeight = maxHeight;
    }

    const consentHeight = this.activeHeights.get('consent') ?? null;
    if (consentHeight !== this.lastConsentBannerHeight) {
      if (consentHeight === null) {
        rootStyle.removeProperty(CONSENT_BANNER_HEIGHT_VAR);
      } else {
        rootStyle.setProperty(CONSENT_BANNER_HEIGHT_VAR, `${consentHeight}px`);
      }
      this.lastConsentBannerHeight = consentHeight;
    }
  }
}
