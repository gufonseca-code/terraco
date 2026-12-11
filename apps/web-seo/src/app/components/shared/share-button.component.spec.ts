import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { LiveAnnouncerService, ToastService } from '../../core';
import { ShareButtonComponent } from './share-button.component';

describe('ShareButtonComponent', () => {
  let fixture: ComponentFixture<ShareButtonComponent>;
  let liveAnnouncer: LiveAnnouncerService;
  let toastService: ToastService;
  const originalShareDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'share');
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
    Navigator.prototype,
    'clipboard',
  );

  function setNavigatorShare(value: Navigator['share'] | undefined): void {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value,
    });
  }

  function setNavigatorClipboard(writeText: ReturnType<typeof vi.fn> | undefined): void {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: writeText ? { writeText } : undefined,
    });
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ShareButtonComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(ShareButtonComponent);
    liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    toastService = TestBed.inject(ToastService);
    fixture.componentRef.setInput('title', 'Prime View — Terraço');
    fixture.componentRef.setInput('text', 'Apartamentos no Estoril');
    fixture.componentRef.setInput('url', 'https://meuterraco.com.br/lancamentos/prime-view');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (originalShareDescriptor) {
      Object.defineProperty(navigator, 'share', originalShareDescriptor);
    } else {
      delete (navigator as { share?: unknown }).share;
    }
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
    } else {
      delete (navigator as { clipboard?: unknown }).clipboard;
    }
  });

  it('calls navigator.share when available and stops click propagation', async () => {
    const shareMock = vi.fn(() => Promise.resolve());
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorShare(shareMock);
    setNavigatorClipboard(clipboardWriteMock);
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    const stopPropagationSpy = vi.spyOn(clickEvent, 'stopPropagation');
    const preventDefaultSpy = vi.spyOn(clickEvent, 'preventDefault');

    button.dispatchEvent(clickEvent);
    await Promise.resolve();

    expect(stopPropagationSpy).toHaveBeenCalledTimes(1);
    expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
    expect(shareMock).toHaveBeenCalledTimes(1);
    expect(shareMock).toHaveBeenCalledWith({
      title: 'Prime View — Terraço',
      text: 'Apartamentos no Estoril',
      url: 'https://meuterraco.com.br/lancamentos/prime-view',
    });
    expect(clipboardWriteMock).not.toHaveBeenCalled();
  });

  it('ignores AbortError from navigator.share without falling back to clipboard', async () => {
    const abortError = new Error('Share canceled');
    abortError.name = 'AbortError';
    const shareMock = vi.fn(() => Promise.reject(abortError));
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorShare(shareMock);
    setNavigatorClipboard(clipboardWriteMock);
    await fixture.whenStable();

    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(shareMock).toHaveBeenCalledTimes(1);
    expect(clipboardWriteMock).not.toHaveBeenCalled();
    expect(announceSpy).not.toHaveBeenCalled();
    expect(fixture.componentInstance.copied()).toBe(false);
    expect(fixture.componentInstance.menuOpen()).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="menu"]')).toBeNull();
  });

  it('opens fallback menu with WhatsApp link and Copiar link when navigator.share is unavailable', async () => {
    setNavigatorShare(undefined);
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorClipboard(clipboardWriteMock);
    fixture.componentRef.setInput('variant', 'button');
    await fixture.whenStable();

    vi.useFakeTimers();
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe('Compartilhar');
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');

    button.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(fixture.componentInstance.menuOpen()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');

    const menu = fixture.nativeElement.querySelector('[role="menu"]') as HTMLElement | null;
    expect(menu).not.toBeNull();
    expect(menu?.classList.contains('top-full')).toBe(true);

    const whatsappLink = menu?.querySelector('a[role="menuitem"]') as HTMLAnchorElement | null;
    expect(whatsappLink).not.toBeNull();
    expect(whatsappLink?.textContent?.trim()).toBe('Compartilhar no WhatsApp');
    expect(whatsappLink?.getAttribute('target')).toBe('_blank');
    expect(whatsappLink?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(whatsappLink?.classList.contains('min-h-[44px]')).toBe(true);
    expect(whatsappLink?.getAttribute('href')).toBe(
      `https://wa.me/?text=${encodeURIComponent('Apartamentos no Estoril https://meuterraco.com.br/lancamentos/prime-view')}`,
    );

    const copyItem = menu?.querySelector('button[role="menuitem"]') as HTMLButtonElement | null;
    expect(copyItem).not.toBeNull();
    expect(copyItem?.textContent?.trim()).toBe('Copiar link');
    expect(copyItem?.classList.contains('min-h-[44px]')).toBe(true);
    expect(clipboardWriteMock).not.toHaveBeenCalled();

    copyItem?.click();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    expect(fixture.componentInstance.menuOpen()).toBe(false);
    expect(clipboardWriteMock).toHaveBeenCalledWith(
      'https://meuterraco.com.br/lancamentos/prime-view',
    );
    expect(announceSpy).toHaveBeenCalledWith('Link copiado');
    expect(toastService.current()).toEqual({
      id: 1,
      message: 'Link copiado',
      tone: 'success',
    });
    expect(fixture.componentInstance.copied()).toBe(true);
    expect(button.textContent?.trim()).toBe('Link copiado');

    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(fixture.componentInstance.copied()).toBe(false);
    expect(button.textContent?.trim()).toBe('Compartilhar');
    expect(toastService.current()?.message).toBe('Link copiado');

    vi.advanceTimersByTime(1000);
    expect(toastService.current()).toBeNull();
  });

  it('encodes title into WhatsApp fallback URL when text input is empty', async () => {
    setNavigatorShare(undefined);
    fixture.componentRef.setInput('text', '');
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();
    fixture.detectChanges();

    const whatsappLink = fixture.nativeElement.querySelector(
      'a[role="menuitem"]',
    ) as HTMLAnchorElement | null;
    expect(whatsappLink?.getAttribute('href')).toBe(
      `https://wa.me/?text=${encodeURIComponent('Prime View — Terraço https://meuterraco.com.br/lancamentos/prime-view')}`,
    );
  });

  it('positions fallback menu above the trigger when menuPlacement is top', async () => {
    setNavigatorShare(undefined);
    fixture.componentRef.setInput('menuPlacement', 'top');
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();
    fixture.detectChanges();

    const menu = fixture.nativeElement.querySelector('[role="menu"]') as HTMLElement | null;
    expect(menu?.classList.contains('bottom-full')).toBe(true);
    expect(menu?.classList.contains('top-full')).toBe(false);
  });

  it('closes fallback menu on Escape and outside click and restores trigger focus on Escape', async () => {
    setNavigatorShare(undefined);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const button = hostEl.querySelector('button') as HTMLButtonElement;

      button.click();
      await Promise.resolve();
      fixture.detectChanges();
      expect(fixture.componentInstance.menuOpen()).toBe(true);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(button);

      button.click();
      await Promise.resolve();
      fixture.detectChanges();
      expect(fixture.componentInstance.menuOpen()).toBe(true);

      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();
      expect(fixture.componentInstance.menuOpen()).toBe(false);
    } finally {
      hostEl.remove();
    }
  });

  it('shows error toast and announces failure when navigator.clipboard.writeText is unavailable while keeping WhatsApp usable', async () => {
    setNavigatorShare(undefined);
    setNavigatorClipboard(undefined);
    await fixture.whenStable();

    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();
    fixture.detectChanges();

    const whatsappLink = fixture.nativeElement.querySelector(
      'a[role="menuitem"]',
    ) as HTMLAnchorElement | null;
    expect(whatsappLink?.getAttribute('href')).toContain('https://wa.me/?text=');

    const copyItem = fixture.nativeElement.querySelector(
      'button[role="menuitem"]',
    ) as HTMLButtonElement;
    copyItem.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(fixture.componentInstance.copied()).toBe(false);
    expect(toastService.current()).toEqual({
      id: 1,
      message: 'Não foi possível copiar o link',
      tone: 'error',
    });
    expect(announceSpy).toHaveBeenCalledWith('Não foi possível copiar o link');
  });

  it('shows error toast and announces failure when navigator.clipboard.writeText rejects', async () => {
    setNavigatorShare(undefined);
    const clipboardWriteMock = vi.fn(() => Promise.reject(new Error('Permission denied')));
    setNavigatorClipboard(clipboardWriteMock);
    await fixture.whenStable();

    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();
    fixture.detectChanges();

    const copyItem = fixture.nativeElement.querySelector(
      'button[role="menuitem"]',
    ) as HTMLButtonElement;
    copyItem.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(fixture.componentInstance.copied()).toBe(false);
    expect(toastService.current()).toEqual({
      id: 1,
      message: 'Não foi possível copiar o link',
      tone: 'error',
    });
    expect(announceSpy).toHaveBeenCalledWith('Não foi possível copiar o link');
  });

  it('applies M3ButtonDirective tonal and icon variants without .terraco-m3-icon-toggle or bg-elevated/92', async () => {
    await fixture.whenStable();
    const iconButton = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(iconButton.classList.contains('terraco-m3-icon-btn')).toBe(true);
    expect(iconButton.classList.contains('terraco-m3-icon-toggle')).toBe(false);
    expect(iconButton.className).not.toContain('bg-elevated/92');

    fixture.componentRef.setInput('variant', 'button');
    await fixture.whenStable();
    const tonalButton = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(tonalButton.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(tonalButton.classList.contains('bg-surface-container')).toBe(true);
    expect(tonalButton.classList.contains('terraco-m3-icon-toggle')).toBe(false);
    expect(tonalButton.className).not.toContain('bg-elevated/92');
  });

  it('opens fallback menu when navigator.share rejects with a non-AbortError and copies on menu click', async () => {
    const shareMock = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorShare(shareMock);
    setNavigatorClipboard(clipboardWriteMock);
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    expect(shareMock).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.menuOpen()).toBe(true);
    expect(clipboardWriteMock).not.toHaveBeenCalled();

    const copyItem = fixture.nativeElement.querySelector(
      'button[role="menuitem"]',
    ) as HTMLButtonElement;
    copyItem.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(clipboardWriteMock).toHaveBeenCalledWith(
      'https://meuterraco.com.br/lancamentos/prime-view',
    );
    expect(liveAnnouncer.message()).toBe('Link copiado');
  });

  it('is a no-op during SSR when PLATFORM_ID is server', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [ShareButtonComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });
    const shareMock = vi.fn(() => Promise.resolve());
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorShare(shareMock);
    setNavigatorClipboard(clipboardWriteMock);

    const serverFixture = TestBed.createComponent(ShareButtonComponent);
    serverFixture.componentRef.setInput('title', 'Prime View');
    serverFixture.componentRef.setInput('url', 'https://meuterraco.com.br/lancamentos/prime-view');
    await serverFixture.whenStable();

    const button = serverFixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();

    expect(shareMock).not.toHaveBeenCalled();
    expect(clipboardWriteMock).not.toHaveBeenCalled();
    expect(serverFixture.componentInstance.menuOpen()).toBe(false);
    expect(serverFixture.nativeElement.querySelector('[role="menu"]')).toBeNull();
  });

  it('moves focus to first menu item on keyboard open and supports ArrowDown, ArrowUp, Home, and End navigation', async () => {
    setNavigatorShare(undefined);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;
      trigger.focus();

      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();

      expect(fixture.componentInstance.menuOpen()).toBe(true);
      const menu = hostEl.querySelector('[role="menu"]') as HTMLElement;
      const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));
      expect(items).toHaveLength(2);
      expect(document.activeElement).toBe(items[0]);

      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(items[1]);

      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(items[0]);

      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(items[1]);

      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(items[0]);
    } finally {
      hostEl.remove();
    }
  });

  it('closes the share menu when focus leaves the host via focusout without a pointer click', async () => {
    setNavigatorShare(undefined);
    const hostEl = fixture.nativeElement as HTMLElement;
    const outsideButton = document.createElement('button');
    outsideButton.type = 'button';
    outsideButton.textContent = 'Outside';
    document.body.append(hostEl, outsideButton);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;
      trigger.click();
      await fixture.whenStable();
      expect(fixture.componentInstance.menuOpen()).toBe(true);

      const menu = hostEl.querySelector('[role="menu"]') as HTMLElement;
      menu.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: outsideButton }),
      );
      await fixture.whenStable();

      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
    } finally {
      hostEl.remove();
      outsideButton.remove();
    }
  });

  it('restores keyboard focus to the trigger after Copiar link click, keyboard Enter activation, and WhatsApp click', async () => {
    setNavigatorShare(undefined);
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorClipboard(clipboardWriteMock);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;

      // Click Copiar link -> restores focus to trigger
      trigger.click();
      await fixture.whenStable();
      const copyItem = hostEl.querySelector('button[role="menuitem"]') as HTMLButtonElement;
      copyItem.focus();
      copyItem.click();
      await Promise.resolve();
      await fixture.whenStable();

      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
      expect(clipboardWriteMock).toHaveBeenCalledTimes(1);

      // Keyboard Enter on Copiar link -> copies and restores focus to trigger
      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      const menu = hostEl.querySelector('[role="menu"]') as HTMLElement;
      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
      await fixture.whenStable();

      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
      expect(clipboardWriteMock).toHaveBeenCalledTimes(2);

      // Click WhatsApp item -> closes menu and restores focus to trigger
      trigger.click();
      await fixture.whenStable();
      const whatsappItem = hostEl.querySelector('a[role="menuitem"]') as HTMLAnchorElement;
      whatsappItem.focus();
      whatsappItem.addEventListener('click', (e) => e.preventDefault(), { once: true });
      whatsappItem.click();
      await fixture.whenStable();

      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
    } finally {
      hostEl.remove();
    }
  });

  it('prevents Escape from bubbling to a parent <dialog closedby="any"> while open and restores trigger focus', async () => {
    setNavigatorShare(undefined);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('open', '');
    const dialogEscapeSpy = vi.fn();
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        dialogEscapeSpy();
      }
    });

    const hostEl = fixture.nativeElement as HTMLElement;
    dialog.appendChild(hostEl);
    document.body.appendChild(dialog);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;
      trigger.click();
      await fixture.whenStable();

      const menu = hostEl.querySelector('[role="menu"]') as HTMLElement;
      expect(menu.getAttribute('popover')).toBe('auto');

      const escapeEvent = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      menu.dispatchEvent(escapeEvent);
      await fixture.whenStable();

      expect(escapeEvent.defaultPrevented).toBe(true);
      expect(dialogEscapeSpy).not.toHaveBeenCalled();
      expect(dialog.hasAttribute('open')).toBe(true);
      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
    } finally {
      dialog.remove();
    }
  });

  it('supports configurable menuAlign and clamps horizontal overflow within 16px viewport gutters', async () => {
    setNavigatorShare(undefined);
    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    });

    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      fixture.componentRef.setInput('menuAlign', 'start');
      await fixture.whenStable();

      const trigger = hostEl.querySelector('button') as HTMLButtonElement;

      // Simulate menu overflowing past the right edge of a 390px viewport
      const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        x: 240,
        y: 120,
        left: 240,
        right: 456,
        top: 120,
        bottom: 220,
        width: 216,
        height: 100,
        toJSON: () => ({}),
      } as DOMRect);

      trigger.click();
      await fixture.whenStable();

      const menu = hostEl.querySelector('[role="menu"]') as HTMLElement;
      expect(menu.classList.contains('left-0')).toBe(true);
      expect(menu.classList.contains('right-0')).toBe(false);
      // maxRight = 390 - 16 = 374; delta = 374 - 456 = -82
      expect(fixture.componentInstance.horizontalShiftPx()).toBe(-82);

      // Close and reopen with menuAlign="end" overflowing past the left edge
      fixture.componentInstance.closeMenu();
      await fixture.whenStable();

      rectSpy.mockReturnValue({
        x: -40,
        y: 120,
        left: -40,
        right: 176,
        top: 120,
        bottom: 220,
        width: 216,
        height: 100,
        toJSON: () => ({}),
      } as DOMRect);

      fixture.componentRef.setInput('menuAlign', 'end');
      await fixture.whenStable();

      trigger.click();
      await fixture.whenStable();

      const endMenu = hostEl.querySelector('[role="menu"]') as HTMLElement;
      expect(endMenu.classList.contains('right-0')).toBe(true);
      expect(endMenu.classList.contains('left-0')).toBe(false);
      // left = -40 < 16 -> delta = 16 - (-40) = 56
      expect(fixture.componentInstance.horizontalShiftPx()).toBe(56);
    } finally {
      hostEl.remove();
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
    }
  });
});
