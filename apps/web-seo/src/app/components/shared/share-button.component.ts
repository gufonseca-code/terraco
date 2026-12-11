import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { LiveAnnouncerService, ToastService } from '../../core';
import { restoreFocus } from './dialog.utils';
import {
  M3ButtonDirective,
  M3OptionDirective,
  type M3ButtonVariant,
} from './m3-tactile.directives';
import { OutsideClickDirective } from './outside-click.directive';
import { TerracoIconComponent } from './terraco-icon.component';

const COPIED_FEEDBACK_DURATION_MS = 2000;
const VIEWPORT_GUTTER_PX = 16;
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
  imports: [M3ButtonDirective, M3OptionDirective, TerracoIconComponent],
  hostDirectives: [OutsideClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.relative]': 'true',
    '[class.inline-flex]': '!fullWidth()',
    '[class.block]': 'fullWidth()',
    '[class.w-full]': 'fullWidth()',
    '(document:keydown.escape)': 'onDocumentEscape($event)',
    '(window:resize)': 'onWindowResize()',
  },
  templateUrl: './share-button.component.html',
})
export class ShareButtonComponent {
  private readonly document = inject(DOCUMENT);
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
  readonly menuAlign = input<'start' | 'end'>('end');

  readonly copied = signal(false);
  readonly menuOpen = signal(false);
  readonly horizontalShiftPx = signal<number>(0);

  protected readonly menuId = `share-menu-${++nextShareMenuId}`;

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');
  private readonly menuRef = viewChild<ElementRef<HTMLElement>>('menuRef');
  private readonly pendingMenuFocus = signal<boolean>(false);
  private wasOpen = false;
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
      return `group inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap ${sizing}`;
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
    const alignClasses = this.menuAlign() === 'start' ? 'left-0 right-auto' : 'left-auto right-0';
    return `absolute z-50 min-w-[216px] max-w-[calc(100vw-2rem)] rounded-lg border border-border-subtle bg-surface-container-lowest p-1.5 shadow-floating ${alignClasses} ${placementClasses}`;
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
      const isOpen = this.menuOpen();
      if (!isOpen) {
        this.wasOpen = false;
        if (this.horizontalShiftPx() !== 0) {
          this.horizontalShiftPx.set(0);
        }
        return;
      }

      const menu = this.menuRef()?.nativeElement;
      if (!menu) {
        return;
      }

      if (!this.wasOpen) {
        this.wasOpen = true;
        this.clampHorizontalPlacement(menu);
      }

      if (!this.pendingMenuFocus()) {
        return;
      }
      this.pendingMenuFocus.set(false);
      const firstItem = menu.querySelector<HTMLElement>('[role="menuitem"]');
      firstItem?.focus();
    });

    this.destroyRef.onDestroy(() => {
      this.clearResetTimer();
    });
  }

  onWindowResize(): void {
    if (!this.menuOpen()) {
      return;
    }
    const menu = this.menuRef()?.nativeElement;
    if (menu) {
      this.clampHorizontalPlacement(menu);
    }
  }

  async onShare(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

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

    this.menuOpen.set(true);
    this.pendingMenuFocus.set(true);
  }

  onMenuKeydown(event: KeyboardEvent): void {
    const menu = this.menuRef()?.nativeElement;
    if (!menu) {
      return;
    }

    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    if (items.length === 0) {
      return;
    }

    const activeElement = this.document.activeElement as HTMLElement | null;
    const currentIndex = activeElement ? items.indexOf(activeElement) : -1;

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % items.length;
        items[nextIndex]?.focus();
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const prevIndex =
          currentIndex === -1 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
        items[prevIndex]?.focus();
        break;
      }
      case 'Home': {
        event.preventDefault();
        items[0]?.focus();
        break;
      }
      case 'End': {
        event.preventDefault();
        items[items.length - 1]?.focus();
        break;
      }
      default:
        break;
    }
  }

  onWhatsAppClick(event: MouseEvent): void {
    event.stopPropagation();
    this.closeMenu();
  }

  async onCopyClick(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.closeMenu();
    if (this.isBrowser) {
      restoreFocus(this.triggerRef()?.nativeElement);
    }

    if (!this.isBrowser) {
      return;
    }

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
    this.pendingMenuFocus.set(false);
  }

  private clampHorizontalPlacement(menu: HTMLElement): void {
    if (!this.isBrowser) {
      return;
    }
    const win = this.document.defaultView;
    if (!win || win.innerWidth <= 0) {
      return;
    }
    const rect = menu.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const maxRight = win.innerWidth - VIEWPORT_GUTTER_PX;
    let delta = 0;
    if (rect.right > maxRight) {
      delta = maxRight - rect.right;
      if (rect.left + delta < VIEWPORT_GUTTER_PX) {
        delta = VIEWPORT_GUTTER_PX - rect.left;
      }
    } else if (rect.left < VIEWPORT_GUTTER_PX) {
      delta = VIEWPORT_GUTTER_PX - rect.left;
      if (rect.right + delta > maxRight) {
        delta = maxRight - rect.right;
      }
    }
    if (delta !== 0) {
      this.horizontalShiftPx.update((current) => Math.round(current + delta));
    }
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
