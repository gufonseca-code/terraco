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
    expect(whatsappLink?.textContent?.trim()).toBe('Enviar no WhatsApp');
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

  it('opens fallback menu with Enter, Space, and ArrowDown focusing Enviar no WhatsApp with roving tabindex', async () => {
    setNavigatorShare(undefined);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;

      for (const key of ['Enter', ' ', 'ArrowDown'] as const) {
        trigger.focus();
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        trigger.dispatchEvent(event);
        await fixture.whenStable();

        expect(event.defaultPrevented).toBe(true);
        expect(fixture.componentInstance.menuOpen()).toBe(true);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');

        const whatsappLink = hostEl.querySelector('a[role="menuitem"]') as HTMLAnchorElement | null;
        const copyItem = hostEl.querySelector(
          'button[role="menuitem"]',
        ) as HTMLButtonElement | null;
        expect(whatsappLink).not.toBeNull();
        expect(copyItem).not.toBeNull();
        expect(document.activeElement).toBe(whatsappLink);
        expect(whatsappLink?.getAttribute('tabindex')).toBe('0');
        expect(copyItem?.getAttribute('tabindex')).toBe('-1');

        fixture.componentInstance.closeMenu();
        await fixture.whenStable();
      }
    } finally {
      hostEl.remove();
    }
  });

  it('opens fallback menu with ArrowUp focusing Copiar link with roving tabindex', async () => {
    setNavigatorShare(undefined);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;
      trigger.focus();

      const event = new KeyboardEvent('keydown', {
        key: 'ArrowUp',
        bubbles: true,
        cancelable: true,
      });
      trigger.dispatchEvent(event);
      await fixture.whenStable();

      expect(event.defaultPrevented).toBe(true);
      expect(fixture.componentInstance.menuOpen()).toBe(true);

      const whatsappLink = hostEl.querySelector('a[role="menuitem"]') as HTMLAnchorElement | null;
      const copyItem = hostEl.querySelector('button[role="menuitem"]') as HTMLButtonElement | null;
      expect(document.activeElement).toBe(copyItem);
      expect(copyItem?.getAttribute('tabindex')).toBe('0');
      expect(whatsappLink?.getAttribute('tabindex')).toBe('-1');
    } finally {
      hostEl.remove();
    }
  });

  it('navigates open menu with ArrowDown, ArrowUp, Home, and End with wrap-around and roving tabindex', async () => {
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

      const whatsappLink = hostEl.querySelector('a[role="menuitem"]') as HTMLAnchorElement;
      const copyItem = hostEl.querySelector('button[role="menuitem"]') as HTMLButtonElement;
      expect(document.activeElement).toBe(whatsappLink);

      // ArrowDown: 0 -> 1
      whatsappLink.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(copyItem);
      expect(copyItem.getAttribute('tabindex')).toBe('0');
      expect(whatsappLink.getAttribute('tabindex')).toBe('-1');

      // ArrowDown wraps: 1 -> 0
      copyItem.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(whatsappLink);
      expect(whatsappLink.getAttribute('tabindex')).toBe('0');
      expect(copyItem.getAttribute('tabindex')).toBe('-1');

      // ArrowUp wraps: 0 -> 1
      whatsappLink.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(copyItem);
      expect(copyItem.getAttribute('tabindex')).toBe('0');
      expect(whatsappLink.getAttribute('tabindex')).toBe('-1');

      // Home -> 0
      copyItem.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(whatsappLink);
      expect(whatsappLink.getAttribute('tabindex')).toBe('0');
      expect(copyItem.getAttribute('tabindex')).toBe('-1');

      // End -> 1
      whatsappLink.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(document.activeElement).toBe(copyItem);
      expect(copyItem.getAttribute('tabindex')).toBe('0');
      expect(whatsappLink.getAttribute('tabindex')).toBe('-1');
    } finally {
      hostEl.remove();
    }
  });

  it('restores focus to trigger when activating Copiar link or Enviar no WhatsApp (including via Space)', async () => {
    setNavigatorShare(undefined);
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorClipboard(clipboardWriteMock);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;

      // 1. Activate Copiar link
      trigger.focus();
      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();

      const copyItem = hostEl.querySelector('button[role="menuitem"]') as HTMLButtonElement;
      expect(document.activeElement).toBe(copyItem);

      copyItem.click();
      await Promise.resolve();
      await Promise.resolve();
      await fixture.whenStable();

      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);

      // 2. Activate Enviar no WhatsApp with Space
      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();

      const whatsappLink = hostEl.querySelector('a[role="menuitem"]') as HTMLAnchorElement;
      expect(document.activeElement).toBe(whatsappLink);
      const clickSpy = vi.fn((e: MouseEvent) => e.preventDefault());
      whatsappLink.addEventListener('click', clickSpy);

      const spaceEvent = new KeyboardEvent('keydown', {
        key: ' ',
        bubbles: true,
        cancelable: true,
      });
      whatsappLink.dispatchEvent(spaceEvent);
      await fixture.whenStable();

      expect(spaceEvent.defaultPrevented).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
    } finally {
      hostEl.remove();
    }
  });

  it('closes menu on Tab and Shift+Tab without trapping focus, and does not steal focus on outside click', async () => {
    setNavigatorShare(undefined);
    const hostEl = fixture.nativeElement as HTMLElement;
    const outsideButton = document.createElement('button');
    outsideButton.type = 'button';
    outsideButton.textContent = 'Outside';
    document.body.appendChild(hostEl);
    document.body.appendChild(outsideButton);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector('button') as HTMLButtonElement;

      for (const shiftKey of [false, true]) {
        trigger.focus();
        trigger.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
        );
        await fixture.whenStable();

        const whatsappLink = hostEl.querySelector('a[role="menuitem"]') as HTMLAnchorElement;
        expect(document.activeElement).toBe(whatsappLink);

        const tabEvent = new KeyboardEvent('keydown', {
          key: 'Tab',
          shiftKey,
          bubbles: true,
          cancelable: true,
        });
        whatsappLink.dispatchEvent(tabEvent);
        await fixture.whenStable();

        expect(tabEvent.defaultPrevented).toBe(false);
        expect(fixture.componentInstance.menuOpen()).toBe(false);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
      }

      // Outside click closes menu without restoring focus back to trigger
      trigger.focus();
      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
      expect(fixture.componentInstance.menuOpen()).toBe(true);

      outsideButton.focus();
      outsideButton.click();
      await fixture.whenStable();

      expect(fixture.componentInstance.menuOpen()).toBe(false);
      expect(document.activeElement).toBe(outsideButton);
    } finally {
      outsideButton.remove();
      hostEl.remove();
    }
  });

  it('preserves async navigator.share flow when activating trigger via Enter or Space', async () => {
    const shareMock = vi.fn(() => Promise.resolve());
    setNavigatorShare(shareMock);
    await fixture.whenStable();

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    await Promise.resolve();

    expect(shareMock).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.menuOpen()).toBe(false);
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
    button.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    button.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
    );
    button.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    await Promise.resolve();

    expect(shareMock).not.toHaveBeenCalled();
    expect(clipboardWriteMock).not.toHaveBeenCalled();
    expect(serverFixture.componentInstance.menuOpen()).toBe(false);
    expect(serverFixture.nativeElement.querySelector('[role="menu"]')).toBeNull();
  });
});
