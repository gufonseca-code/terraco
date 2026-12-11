import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../core';
import { SnackbarComponent } from './snackbar.component';

describe('SnackbarComponent', () => {
  let fixture: ComponentFixture<SnackbarComponent>;
  let toastService: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SnackbarComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(SnackbarComponent);
    toastService = TestBed.inject(ToastService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when there is no active toast', async () => {
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).toBeNull();
  });

  it('renders success snackbar with safe-area and bottom-inset clearance', async () => {
    toastService.success('Link copiado');
    await fixture.whenStable();

    const snackbar = fixture.nativeElement.querySelector(
      '[data-testid="snackbar"]',
    ) as HTMLElement | null;
    expect(snackbar).not.toBeNull();
    expect(snackbar?.getAttribute('role')).toBe('status');
    expect(snackbar?.getAttribute('data-tone')).toBe('success');
    expect(snackbar?.textContent?.trim()).toBe('Link copiado');
    expect(snackbar?.style.bottom).toContain('env(safe-area-inset-bottom, 0px)');
    expect(snackbar?.style.bottom).toContain('--terraco-bottom-inset');
    expect(snackbar?.style.bottom).toContain('--terraco-consent-banner-inset');
  });

  it('renders error snackbar and removes it after 3000ms', async () => {
    vi.useFakeTimers();

    toastService.error('Não foi possível copiar o link');
    fixture.detectChanges();

    const snackbar = fixture.nativeElement.querySelector(
      '[data-testid="snackbar"]',
    ) as HTMLElement | null;
    expect(snackbar).not.toBeNull();
    expect(snackbar?.getAttribute('data-tone')).toBe('error');
    expect(snackbar?.textContent?.trim()).toBe('Não foi possível copiar o link');

    vi.advanceTimersByTime(3000);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).toBeNull();
  });

  it('promotes snackbar to top layer via popover="manual" with pointer-events-auto and re-promotes on modal open or new toast', async () => {
    const showPopoverSpy = vi.fn(function (this: HTMLElement) {
      this.dataset['popoverOpen'] = 'true';
    });
    const hidePopoverSpy = vi.fn(function (this: HTMLElement) {
      delete this.dataset['popoverOpen'];
    });
    const originalShowPopover = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'showPopover',
    );
    const originalHidePopover = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'hidePopover',
    );
    const originalMatches = HTMLElement.prototype.matches;

    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      writable: true,
      value: showPopoverSpy,
    });
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', {
      configurable: true,
      writable: true,
      value: hidePopoverSpy,
    });
    vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (
      this: HTMLElement,
      selector: string,
    ) {
      if (selector === ':popover-open') {
        return this.dataset['popoverOpen'] === 'true';
      }
      return originalMatches.call(this, selector);
    });

    try {
      toastService.success('Link copiado');
      await fixture.whenStable();

      const snackbar = fixture.nativeElement.querySelector(
        '[data-testid="snackbar"]',
      ) as HTMLElement | null;
      expect(snackbar).not.toBeNull();
      expect(snackbar?.getAttribute('popover')).toBe('manual');
      expect(snackbar?.classList.contains('pointer-events-auto')).toBe(true);
      expect(snackbar?.classList.contains('pointer-events-none')).toBe(false);
      expect(showPopoverSpy).toHaveBeenCalledTimes(1);

      // Re-promote when a modal dialog opens above the active snackbar.
      toastService.promoteActiveToTopLayer();
      await fixture.whenStable();
      expect(hidePopoverSpy).toHaveBeenCalledTimes(1);
      expect(showPopoverSpy).toHaveBeenCalledTimes(2);

      // Re-promote when a new toast replaces the active toast.
      toastService.error('Não foi possível copiar o link');
      await fixture.whenStable();
      expect(hidePopoverSpy).toHaveBeenCalledTimes(2);
      expect(showPopoverSpy).toHaveBeenCalledTimes(3);
    } finally {
      if (originalShowPopover) {
        Object.defineProperty(HTMLElement.prototype, 'showPopover', originalShowPopover);
      } else {
        delete (HTMLElement.prototype as { showPopover?: unknown }).showPopover;
      }
      if (originalHidePopover) {
        Object.defineProperty(HTMLElement.prototype, 'hidePopover', originalHidePopover);
      } else {
        delete (HTMLElement.prototype as { hidePopover?: unknown }).hidePopover;
      }
    }
  });

  it('renders an interactive action button that triggers onAction and dismisses the snackbar', async () => {
    const onUndo = vi.fn();
    toastService.show('3 lançamentos removidos', {
      tone: 'success',
      action: { label: 'Desfazer', onAction: onUndo },
    });
    await fixture.whenStable();

    const actionButton = fixture.nativeElement.querySelector(
      '[data-testid="snackbar-action"]',
    ) as HTMLButtonElement | null;
    expect(actionButton).not.toBeNull();
    expect(actionButton?.textContent?.trim()).toBe('Desfazer');

    actionButton?.click();
    await fixture.whenStable();

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(toastService.current()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).toBeNull();
  });
});
