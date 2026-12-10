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
  });

  it('falls back to navigator.clipboard.writeText and announces "Link copiado"', async () => {
    setNavigatorShare(undefined);
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorClipboard(clipboardWriteMock);
    fixture.componentRef.setInput('variant', 'button');
    await fixture.whenStable();

    vi.useFakeTimers();
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe('Compartilhar');

    button.click();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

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

  it('shows error toast and announces failure when navigator.clipboard.writeText is unavailable', async () => {
    setNavigatorShare(undefined);
    setNavigatorClipboard(undefined);
    await fixture.whenStable();

    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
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

  it('falls back to clipboard when navigator.share rejects with a non-AbortError', async () => {
    const shareMock = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
    const clipboardWriteMock = vi.fn(() => Promise.resolve());
    setNavigatorShare(shareMock);
    setNavigatorClipboard(clipboardWriteMock);
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(shareMock).toHaveBeenCalledTimes(1);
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
  });
});
