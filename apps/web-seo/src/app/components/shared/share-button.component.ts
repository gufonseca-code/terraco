import { Menu, MenuItem, MenuTrigger } from '@angular/aria/menu';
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
import { M3ButtonDirective, type M3ButtonVariant } from './m3-tactile.directives';
import { OutsideClickDirective } from './outside-click.directive';
import {
  type PopoverPosition,
  applyFixedPopoverPosition,
  computeHorizontalClampDelta,
  focusActiveMenuItem,
  hasNativePopoverSupport,
  hideNativePopover,
  openNativePopover,
} from './popover-position.utils';
import { TerracoIconComponent } from './terraco-icon.component';

const COPIED_FEEDBACK_DURATION_MS = 2000;
const COPY_SUCCESS_MESSAGE = 'Link copiado';
const COPY_ERROR_MESSAGE = 'Não foi possível copiar o link';

type ShareMenuAction = 'whatsapp' | 'copy';

let nextShareMenuId = 0;

/**
 * Reusable share button supporting M3 Expressive icon and tonal pill variants.
 * Uses the Web Share API when available, falls back to an Angular ARIA popover
 * menu with WhatsApp co-buyer sharing and clipboard copy, and surfaces feedback
 * through both ToastService (snackbar) and LiveAnnouncerService.
 */
@Component({
  selector: 'app-share-button',
  imports: [Menu, MenuItem, MenuTrigger, M3ButtonDirective, TerracoIconComponent],
  hostDirectives: [OutsideClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.relative]': 'true',
    '[class.inline-flex]': '!fullWidth()',
    '[class.block]': 'fullWidth()',
    '[class.w-full]': 'fullWidth()',
    '(document:keydown.escape)': 'onEscape($event)',
    '(window:resize)': 'onViewportChange()',
    '(window:scroll)': 'onViewportChange()',
    '(focusout)': 'onHostFocusOut($event)',
  },
  templateUrl: './share-button.component.html',
})
export class ShareButtonComponent {
  private readonly document = inject(DOCUMENT);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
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
  readonly horizontalShiftPx = signal<number>(0);
  readonly popoverPosition = signal<PopoverPosition | null>(null);

  protected readonly menuId = `share-menu-${++nextShareMenuId}`;
  protected readonly nativePopoverSupported = this.isBrowser && hasNativePopoverSupport();

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');
  private readonly menuRef = viewChild<ElementRef<HTMLElement>>('menuRef');
  private readonly menuTrigger = viewChild<MenuTrigger<ShareMenuAction>>(MenuTrigger);
  protected readonly menuDirective = viewChild<Menu<ShareMenuAction>>(Menu);

  readonly menuOpen = computed(() => this.menuTrigger()?.expanded() ?? false);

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
    const alignClasses = this.menuAlign() === 'start' ? 'left-0 right-auto' : 'right-0 left-auto';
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
      const triggerEl = this.triggerRef()?.nativeElement;
      if (triggerEl && triggerEl.getAttribute('aria-haspopup') !== 'menu') {
        triggerEl.setAttribute('aria-haspopup', 'menu');
      }

      const isOpen = this.menuOpen();
      if (!isOpen) {
        this.wasOpen = false;
        if (this.horizontalShiftPx() !== 0) {
          this.horizontalShiftPx.set(0);
        }
        if (this.popoverPosition() !== null) {
          this.popoverPosition.set(null);
        }
        return;
      }

      const menuEl = this.menuRef()?.nativeElement;
      if (!menuEl) {
        return;
      }

      if (!this.wasOpen) {
        this.wasOpen = true;
        this.syncMenuPosition(menuEl);
        if (this.isBrowser) {
          focusActiveMenuItem(menuEl, this.document);
        }
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearResetTimer();
    });
  }

  async onShare(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    if (!this.isBrowser) {
      event.stopImmediatePropagation();
      this.closeMenu();
      return;
    }

    const shareUrl = this.url().trim();
    if (!shareUrl) {
      event.stopImmediatePropagation();
      this.closeMenu();
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      event.stopImmediatePropagation();
      this.closeMenu();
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
        this.menuTrigger()?.open();
      }
    }
  }

  onWhatsAppClick(event: MouseEvent): void {
    event.stopPropagation();
    this.closeMenu();
    this.focusTrigger();
  }

  async onCopyClick(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.closeMenu();
    this.focusTrigger();
    await this.performCopy();
  }

  async onMenuItemSelected(action: ShareMenuAction | undefined): Promise<void> {
    if (!action) {
      return;
    }
    this.closeMenu();
    this.focusTrigger();

    if (!this.isBrowser) {
      return;
    }

    if (action === 'whatsapp') {
      const win = this.document.defaultView;
      win?.open(this.whatsappHref(), '_blank', 'noopener,noreferrer');
      return;
    }

    if (action === 'copy') {
      await this.performCopy();
    }
  }

  onEscape(event: Event): void {
    if (!this.menuOpen()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.closeMenu();
    this.focusTrigger();
  }

  onHostFocusOut(event: FocusEvent): void {
    if (!this.menuOpen()) {
      return;
    }
    const relatedTarget = event.relatedTarget as Node | null;
    if (relatedTarget && this.hostRef.nativeElement.contains(relatedTarget)) {
      return;
    }
    this.closeMenu();
  }

  onPopoverToggle(event: Event): void {
    const toggleEvent = event as Event & { newState?: string };
    if (toggleEvent.newState !== 'closed' || !this.menuOpen()) {
      return;
    }
    this.menuTrigger()?.close();
    const active = this.isBrowser ? this.document.activeElement : null;
    if (!active || active === this.document.body || active === this.document.documentElement) {
      this.focusTrigger();
    }
  }

  onViewportChange(): void {
    const menuEl = this.menuOpen() ? this.menuRef()?.nativeElement : null;
    if (menuEl) {
      this.syncMenuPosition(menuEl, false);
    }
  }

  closeMenu(): void {
    hideNativePopover(this.menuRef()?.nativeElement);
    this.menuTrigger()?.close();
  }

  private focusTrigger(): void {
    if (this.isBrowser) {
      restoreFocus(this.triggerRef()?.nativeElement);
    }
  }

  private syncMenuPosition(menuEl: HTMLElement, openPopover = true): void {
    const win = this.isBrowser ? this.document.defaultView : null;
    if (!win) {
      return;
    }
    if (this.nativePopoverSupported) {
      if (openPopover) {
        openNativePopover(menuEl);
      }
      const triggerEl = this.triggerRef()?.nativeElement;
      if (!triggerEl) {
        return;
      }
      const pos = applyFixedPopoverPosition(
        menuEl,
        triggerEl,
        win,
        this.menuAlign(),
        this.menuPlacement(),
      );
      if (pos) {
        this.popoverPosition.set(pos);
      }
      return;
    }
    const delta = computeHorizontalClampDelta(menuEl, win);
    if (delta !== 0) {
      this.horizontalShiftPx.update((current) => Math.round(current + delta));
    }
  }

  private async performCopy(): Promise<void> {
    if (!this.isBrowser) {
      return;
    }

    const shareUrl = this.url().trim();
    if (!shareUrl) {
      return;
    }

    await this.copyToClipboard(shareUrl);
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
