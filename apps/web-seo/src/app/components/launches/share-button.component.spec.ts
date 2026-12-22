import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ShareButtonComponent } from './share-button.component';

describe('ShareButtonComponent', () => {
  let fixture: ComponentFixture<ShareButtonComponent>;
  let originalShare: Navigator['share'] | undefined;
  let originalClipboard: Clipboard | undefined;

  beforeEach(() => {
    originalShare = navigator.share;
    originalClipboard = navigator.clipboard;

    TestBed.configureTestingModule({
      imports: [ShareButtonComponent],
      providers: [provideZonelessChangeDetection()],
    });

    fixture = TestBed.createComponent(ShareButtonComponent);
    fixture.componentRef.setInput('title', 'Prime View');
    fixture.componentRef.setInput(
      'url',
      'https://meuterraco.com.br/lancamentos/prime-view?utm_source=shared&utm_medium=copy_share',
    );
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: originalShare,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: originalClipboard,
    });
    vi.useRealTimers();
  });

  it('copies URL to clipboard on desktop, stops propagation, and announces Link copiado via aria-live', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: { writeText },
    });

    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector(
      '[data-testid="share-button"]',
    ) as HTMLButtonElement;
    const liveRegion = fixture.nativeElement.querySelector(
      '[data-testid="share-live-status"]',
    ) as HTMLElement;

    expect(button.getAttribute('aria-label')).toBe('Compartilhar Prime View');
    expect(liveRegion.getAttribute('aria-live')).toBe('polite');

    const parentClickSpy = vi.fn();
    fixture.nativeElement.addEventListener('click', parentClickSpy);

    button.click();
    await fixture.whenStable();

    expect(parentClickSpy).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith(
      'https://meuterraco.com.br/lancamentos/prime-view?utm_source=shared&utm_medium=copy_share',
    );
    expect(liveRegion.textContent?.trim()).toBe('Link copiado');
    expect(
      fixture.nativeElement.querySelector('[data-testid="share-copied-badge"]')?.textContent,
    ).toContain('Link copiado');
  });

  it('invokes navigator.share when available instead of clipboard', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: share,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: { writeText },
    });

    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector(
      '[data-testid="share-button"]',
    ) as HTMLButtonElement;
    button.click();
    await fixture.whenStable();

    expect(share).toHaveBeenCalledWith({
      title: 'Prime View',
      text: undefined,
      url: 'https://meuterraco.com.br/lancamentos/prime-view?utm_source=shared&utm_medium=copy_share',
    });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('renders pill variant with custom label and visible confirmation pill on copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: { writeText },
    });

    fixture.componentRef.setInput('variant', 'pill');
    fixture.componentRef.setInput('label', 'Compartilhar comparativo');
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector(
      '[data-testid="share-button"]',
    ) as HTMLButtonElement;
    expect(button.textContent).toContain('Compartilhar comparativo');

    button.click();
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('[data-testid="share-copied-pill"]')?.textContent,
    ).toContain('Link copiado');
  });
});
