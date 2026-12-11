import { isPlatformBrowser } from '@angular/common';
import { Menu, MenuItem, MenuTrigger } from '@angular/aria/menu';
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
} from '@angular/core';
import { LiveAnnouncerService, ToastService } from '../../core';
import { restoreFocus } from './dialog.utils';
import { M3ButtonDirective, type M3ButtonVariant } from './m3-tactile.directives';
import { OutsideClickDirective } from './outside-click.directive';
import { TerracoIconComponent } from './terraco-icon.component';

const COPIED_FEEDBACK_DURATION_MS = 2000;
const COPY_SUCCESS_MESSAGE = 'Link copiado';
const COPY_ERROR_MESSAGE = 'Não foi possível copiar o link';

type ShareMenuAction = 'whatsapp' | 'copy';

let nextShareMenuId = 0;

/**
 * Reusable share button supporting M3 Expressive icon and tonal pill variants.
 * Uses the Web Share API when available, falls back to an anchored `@angular/aria/menu`
 * share menu with WhatsApp co-buyer sharing and clipboard copy, and surfaces feedback
 * through both ToastService (snackbar) and LiveAnnouncerService.
 */
@Component({
  selector: 'app-share-button',
  imports: [M3ButtonDirective, Menu, MenuItem, MenuTrigger, TerracoIconComponent],
  hostDirectives: [OutsideClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.relative]': 'true',
    '[class.inline-flex]': '!fullWidth()',
    '[class.block]': 'fullWidth()',
    '[class.w-full]': 'fullWidth()',
    '(keydown.escape)': 'onHostEscape($event)',
    '(document:keydown.escape)': 'onDocumentEscape($event)',
  },
  template: `
    <button
      #triggerRef
      #menuTrigger="ngMenuTrigger"
      type="button"
      appM3Button
      ngMenuTrigger
      [menu]="shareMenu()"
      [variant]="m3Variant()"
      (click)="onShare($event)"
      [attr.aria-haspopup]="'menu'"
      [attr.aria-expanded]="menuOpen()"
      [attr.aria-controls]="menuOpen() ? menuId : null"
      [attr.aria-label]="resolvedAriaLabel()"
      [attr.title]="copied() ? 'Link copiado' : label()"
      [class]="buttonClasses()"
    >
      <app-icon [name]="copied() ? 'check' : 'share'" [svgClass]="iconClasses()" />
      @if (variant() === 'button') {
        <span [class]="compactOnMobile() ? 'hidden sm:inline' : ''">
          {{ copied() ? 'Link copiado' : label() }}
        </span>
      }
    </button>

    @if (menuOpen()) {
      <div
        #shareMenu="ngMenu"
        ngMenu
        [id]="menuId"
        [wrap]="true"
        (itemSelected)="onMenuItemSelected($event)"
        [attr.aria-label]="resolvedAriaLabel()"
        [class]="menuClasses()"
      >
        <a
          ngMenuItem
          value="whatsapp"
          [href]="whatsappHref()"
          target="_blank"
          rel="noopener noreferrer"
          (click)="onWhatsAppClick($event)"
          class="type-ui-meta flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-ink transition-colors hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink motion-reduce:transition-none"
        >
          <app-icon name="whatsapp" svgClass="h-4 w-4 shrink-0 text-brand" />
          <span>Enviar no WhatsApp</span>
        </a>
        <button
          type="button"
          ngMenuItem
          value="copy"
          (click)="onCopyClick($event)"
          class="type-ui-meta flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-ink transition-colors hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink motion-reduce:transition-none"
        >
          <app-icon
            [name]="copied() ? 'check' : 'share'"
            svgClass="h-4 w-4 shrink-0 text-ink-muted"
          />
          <span>Copiar link</span>
        </button>
      </div>
    }
  `,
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

  protected readonly menuId = `share-menu-${++nextShareMenuId}`;

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');
  private readonly menuTrigger = viewChild<MenuTrigger<ShareMenuAction>>('menuTrigger');
  protected readonly shareMenu = viewChild<Menu<ShareMenuAction>>('shareMenu');
  readonly menuOpen = computed(() => this.menuTrigger()?.expanded() ?? false);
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
    afterRenderEffect({
      write: () => {
        this.menuOpen();
        this.triggerRef()?.nativeElement.setAttribute('aria-haspopup', 'menu');
      },
    });

    this.outsideClick.appOutsideClick.subscribe(() => {
      if (this.menuOpen()) {
        this.closeMenu();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearResetTimer();
    });
  }

  async onShare(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    // MenuTrigger's host (click) handler runs before this template listener and
    // toggles expanded(). If it just closed an open menu, nothing else to do.
    if (!this.menuOpen()) {
      return;
    }

    if (!this.isBrowser) {
      this.closeMenu();
      return;
    }

    const shareUrl = this.url().trim();
    if (!shareUrl) {
      this.closeMenu();
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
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
      }
      this.openMenu();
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
    await this.copyShareUrl();
  }

  onMenuItemSelected(action: ShareMenuAction | undefined): void {
    if (!this.isBrowser || !action) {
      return;
    }

    if (action === 'copy') {
      void this.copyShareUrl();
      return;
    }

    if (action === 'whatsapp' && typeof window !== 'undefined') {
      window.open(this.whatsappHref(), '_blank', 'noopener,noreferrer');
    }
  }

  onHostEscape(event: Event): void {
    // MenuPattern handles Escape before the event bubbles to this host, so
    // stopping propagation prevents an enclosing <dialog> from closing too.
    if (event.defaultPrevented || this.menuOpen()) {
      event.stopPropagation();
    }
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

  openMenu(): void {
    this.menuTrigger()?.open();
  }

  closeMenu(): void {
    this.menuTrigger()?.close();
  }

  private async copyShareUrl(): Promise<void> {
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
