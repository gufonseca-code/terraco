import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { LiveAnnouncerService, ToastService } from '../../core';
import { restoreFocus } from './dialog.utils';
import { M3ButtonDirective, type M3ButtonVariant } from './m3-tactile.directives';
import { OutsideClickDirective } from './outside-click.directive';
import { TerracoIconComponent } from './terraco-icon.component';

const COPIED_FEEDBACK_DURATION_MS = 2000;
const COPY_SUCCESS_MESSAGE = 'Link copiado';
const COPY_ERROR_MESSAGE = 'Não foi possível copiar o link';

let nextShareMenuId = 0;

/**
 * Reusable share button supporting M3 Expressive icon and tonal pill variants.
 * Uses the Web Share API when available, falls back to an anchored share menu
 * with WhatsApp co-buyer sharing and clipboard copy, and surfaces feedback
 * through both ToastService (snackbar) and LiveAnnouncerService.
 */
@Component({
  selector: 'app-share-button',
  imports: [M3ButtonDirective, TerracoIconComponent],
  hostDirectives: [OutsideClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.relative]': 'true',
    '[class.inline-flex]': '!fullWidth()',
    '[class.block]': 'fullWidth()',
    '[class.w-full]': 'fullWidth()',
    '(document:keydown.escape)': 'onDocumentEscape($event)',
  },
  templateUrl: './share-button.component.html',
})
export class ShareButtonComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly toast = inject(ToastService);
  private readonly outsideClick = inject(OutsideClickDirective);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly title = input.required<string>();
  readonly text = input<string>('');
  readonly url = input.required<string>();
  readonly variant = input<'icon' | 'button'>('icon');
  readonly label = input<string>('Compartilhar');
  readonly ariaLabel = input<string>('');
  readonly compactOnMobile = input<boolean>(false);
  readonly fullWidth = input<boolean>(false);
  readonly menuPlacement = input<'top' | 'bottom'>('bottom');

  readonly copied = signal(false);
  readonly menuOpen = signal(false);
  readonly activeItemIndex = signal<number>(0);

  protected readonly menuId = `share-menu-${++nextShareMenuId}`;

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');
  private readonly menuItemRefs = viewChildren<ElementRef<HTMLElement>>('menuItemRef');
  private readonly pendingFocusIndex = signal<number | null>(null);
  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  readonly m3Variant = computed<M3ButtonVariant>(() =>
    this.variant() === 'button' ? 'tonal' : 'icon',
  );

  readonly resolvedAriaLabel = computed(() => {
    if (this.copied()) {
      return COPY_SUCCESS_MESSAGE;
    }
    const custom = this.ariaLabel().trim();
    if (custom) {
      return custom;
    }
    return `Compartilhar ${this.title()}`;
  });

  readonly whatsappHref = computed(() => {
    const shareUrl = this.url().trim();
    const message = [this.text().trim() || this.title().trim(), shareUrl].filter(Boolean).join(' ');
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  });

  readonly buttonClasses = computed(() => {
    if (this.variant() === 'button') {
      const sizing = this.fullWidth()
        ? 'type-ui-label w-full min-h-[44px] px-5 py-2 sm:min-h-[48px] sm:py-2.5'
        : this.compactOnMobile()
          ? 'type-ui-meta min-h-[44px] min-w-[44px] px-0 sm:min-w-0 sm:px-3.5'
          : 'type-ui-meta min-h-[44px] px-4';
      const copiedClasses = this.copied()
        ? 'border-brand/35! bg-brand-soft! text-brand! shadow-chip'
        : '';
      return `group inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap ${sizing} ${copiedClasses}`.trim();
    }

    return `group inline-flex h-11 w-11 shrink-0 items-center justify-center border ${
      this.copied()
        ? 'border-brand/35 bg-brand-soft text-brand shadow-chip'
        : 'border-border-subtle bg-surface-container text-ink hover:border-ink/25 hover:bg-surface-container-high hover:text-brand'
    }`;
  });

  readonly menuClasses = computed(() => {
    const placementClasses =
      this.menuPlacement() === 'top'
        ? 'bottom-full mb-2 origin-bottom'
        : 'top-full mt-2 origin-top';
    return `absolute right-0 z-50 min-w-[216px] max-w-[calc(100vw-2rem)] rounded-lg border border-border-subtle bg-surface-container-lowest p-1.5 shadow-floating ${placementClasses}`;
  });

  readonly iconClasses = computed(
    () =>
      'h-4 w-4 shrink-0 transition-transform duration-[var(--duration-spring-fast)] ease-[var(--ease-spring-fast)] group-active:scale-90 motion-reduce:transition-none motion-reduce:group-active:scale-100',
  );

  constructor() {
    this.outsideClick.appOutsideClick.subscribe(() => {
      if (this.menuOpen()) {
        this.closeMenu();
      }
    });

    afterRenderEffect(() => {
      if (!this.isBrowser || !this.menuOpen()) {
        return;
      }
      const targetIndex = this.pendingFocusIndex();
      if (targetIndex === null) {
        return;
      }
      const items = this.menuItemRefs();
      if (items.length === 0) {
        return;
      }
      const clampedIndex = Math.min(Math.max(targetIndex, 0), items.length - 1);
      this.pendingFocusIndex.set(null);
      this.activeItemIndex.set(clampedIndex);
      items[clampedIndex]?.nativeElement.focus();
    });

    this.destroyRef.onDestroy(() => {
      this.clearResetTimer();
    });
  }

  async onShare(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    await this.activateShare(this.isKeyboardActivation(event));
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    if (!this.isBrowser || !this.url().trim()) {
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const targetIndex = event.key === 'ArrowUp' ? 1 : 0;
      this.openFallbackMenu(targetIndex);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      void this.activateShare(true);
    }
  }

  onMenuKeydown(event: KeyboardEvent): void {
    if (!this.menuOpen()) {
      return;
    }

    const items = this.menuItemRefs();
    if (items.length === 0) {
      return;
    }

    if (event.key === 'Tab') {
      this.closeMenu();
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeMenu();
      if (this.isBrowser) {
        restoreFocus(this.triggerRef()?.nativeElement);
      }
      return;
    }

    if (event.key === ' ') {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const anchor = target?.closest<HTMLAnchorElement>('a[role="menuitem"]');
      if (anchor) {
        event.preventDefault();
        event.stopPropagation();
        anchor.click();
      }
      return;
    }

    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const focusedIndex = items.findIndex((item) => item.nativeElement === activeEl);
    const currentIndex = focusedIndex >= 0 ? focusedIndex : this.activeItemIndex();

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      this.focusMenuItem(currentIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      this.focusMenuItem(currentIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      event.stopPropagation();
      this.focusMenuItem(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      this.focusMenuItem(items.length - 1);
    }
  }

  onWhatsAppClick(event: MouseEvent): void {
    event.stopPropagation();
    this.closeMenu();
    if (this.isBrowser) {
      restoreFocus(this.triggerRef()?.nativeElement);
    }
  }

  async onCopyClick(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.closeMenu();

    if (!this.isBrowser) {
      return;
    }

    restoreFocus(this.triggerRef()?.nativeElement);

    const shareUrl = this.url().trim();
    if (!shareUrl) {
      return;
    }

    await this.copyToClipboard(shareUrl);
  }

  onDocumentEscape(event: Event): void {
    if (!this.menuOpen()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.closeMenu();
    if (this.isBrowser) {
      restoreFocus(this.triggerRef()?.nativeElement);
    }
  }

  closeMenu(): void {
    this.menuOpen.set(false);
    this.pendingFocusIndex.set(null);
    this.activeItemIndex.set(0);
  }

  private async activateShare(focusFirstItem: boolean): Promise<void> {
    if (!this.isBrowser) {
      return;
    }

    const shareUrl = this.url().trim();
    if (!shareUrl) {
      return;
    }

    if (this.menuOpen()) {
      this.closeMenu();
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const shareData: ShareData = {
          title: this.title(),
          url: shareUrl,
          ...(this.text().trim() ? { text: this.text().trim() } : {}),
        };
        await navigator.share(shareData);
        return;
      } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
          return;
        }
        // Fall back to share menu on non-abort share failures.
      }
    }

    this.openFallbackMenu(focusFirstItem ? 0 : null);
  }

  private openFallbackMenu(focusIndex: number | null): void {
    this.activeItemIndex.set(focusIndex ?? 0);

    if (!this.menuOpen()) {
      this.pendingFocusIndex.set(focusIndex);
      this.menuOpen.set(true);
      return;
    }

    if (focusIndex !== null) {
      this.focusMenuItem(focusIndex);
    }
  }

  private focusMenuItem(index: number): void {
    const items = this.menuItemRefs();
    if (items.length === 0) {
      return;
    }
    const safeIndex = ((index % items.length) + items.length) % items.length;
    this.activeItemIndex.set(safeIndex);
    if (this.isBrowser) {
      items[safeIndex]?.nativeElement.focus();
    }
  }

  private isKeyboardActivation(event: Event): boolean {
    return !(event instanceof MouseEvent) || event.detail === 0;
  }

  private async copyToClipboard(url: string): Promise<void> {
    if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
      this.notifyCopyError();
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      this.toast.success(COPY_SUCCESS_MESSAGE);
      this.liveAnnouncer.announce(COPY_SUCCESS_MESSAGE);
      this.clearResetTimer();
      this.resetTimer = setTimeout(() => {
        this.resetTimer = null;
        this.copied.set(false);
      }, COPIED_FEEDBACK_DURATION_MS);
    } catch {
      this.notifyCopyError();
    }
  }

  private notifyCopyError(): void {
    this.clearResetTimer();
    this.copied.set(false);
    this.toast.error(COPY_ERROR_MESSAGE);
    this.liveAnnouncer.announce(COPY_ERROR_MESSAGE);
  }

  private clearResetTimer(): void {
    if (this.resetTimer !== null) {
      clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }
}
