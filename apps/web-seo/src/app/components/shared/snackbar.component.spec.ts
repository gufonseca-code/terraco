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

  it('renders success snackbar with safe-area, smooth bottom transition, wrapping, and dismiss button', async () => {
    toastService.success('Link copiado');
    await fixture.whenStable();

    const snackbar = fixture.nativeElement.querySelector(
      '[data-testid="snackbar"]',
    ) as HTMLElement | null;
    expect(snackbar).not.toBeNull();
    expect(snackbar?.getAttribute('role')).toBe('status');
    expect(snackbar?.getAttribute('aria-live')).toBe('polite');
    expect(snackbar?.getAttribute('data-tone')).toBe('success');
    expect(snackbar?.textContent?.trim()).toBe('Link copiado');
    expect(snackbar?.classList.contains('pointer-events-none')).toBe(false);
    expect(snackbar?.classList.contains('rounded-pill')).toBe(false);
    expect(snackbar?.classList.contains('transition-[bottom]')).toBe(true);
    expect(snackbar?.classList.contains('motion-reduce:transition-none')).toBe(true);
    expect(snackbar?.style.bottom).toContain('env(safe-area-inset-bottom, 0px)');
    expect(snackbar?.style.bottom).toContain('--terraco-bottom-inset');
    expect(snackbar?.style.bottom).toContain('--terraco-consent-banner-inset');

    const messageSpan = snackbar?.querySelector('span') as HTMLElement | null;
    expect(messageSpan?.classList.contains('whitespace-nowrap')).toBe(false);
    expect(messageSpan?.classList.contains('break-words')).toBe(true);

    const dismissButton = snackbar?.querySelector(
      '[data-testid="snackbar-dismiss"]',
    ) as HTMLButtonElement | null;
    expect(dismissButton).not.toBeNull();
    expect(dismissButton?.getAttribute('aria-label')).toBe('Fechar aviso');
    expect(dismissButton?.classList.contains('min-h-[44px]')).toBe(true);
    expect(dismissButton?.classList.contains('min-w-[44px]')).toBe(true);
  });

  it('renders error snackbar with assertive alert role and removes it after 6000ms', () => {
    vi.useFakeTimers();

    toastService.error('Não foi possível copiar para a área de transferência.');
    fixture.detectChanges();

    const snackbar = fixture.nativeElement.querySelector(
      '[data-testid="snackbar"]',
    ) as HTMLElement | null;
    expect(snackbar).not.toBeNull();
    expect(snackbar?.getAttribute('role')).toBe('alert');
    expect(snackbar?.getAttribute('aria-live')).toBe('assertive');
    expect(snackbar?.getAttribute('data-tone')).toBe('error');
    expect(snackbar?.textContent?.trim()).toBe(
      'Não foi possível copiar para a área de transferência.',
    );

    vi.advanceTimersByTime(5999);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).not.toBeNull();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).toBeNull();
  });

  it('dismisses the active snackbar when the close button is clicked', async () => {
    toastService.error('Não foi possível copiar o link');
    await fixture.whenStable();

    const dismissButton = fixture.nativeElement.querySelector(
      '[data-testid="snackbar-dismiss"]',
    ) as HTMLButtonElement | null;
    expect(dismissButton).not.toBeNull();

    dismissButton?.click();
    fixture.detectChanges();

    expect(toastService.current()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).toBeNull();
  });

  it('pauses auto-dismiss on hover and focus and resumes remaining time when both leave', () => {
    vi.useFakeTimers();

    toastService.error('Não foi possível copiar para a área de transferência.');
    fixture.detectChanges();

    const snackbar = fixture.nativeElement.querySelector('[data-testid="snackbar"]') as HTMLElement;
    const dismissButton = snackbar.querySelector(
      '[data-testid="snackbar-dismiss"]',
    ) as HTMLButtonElement;

    vi.advanceTimersByTime(2000);
    snackbar.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(10000);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).not.toBeNull();

    dismissButton.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    snackbar.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(10000);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).not.toBeNull();

    snackbar.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    vi.advanceTimersByTime(3999);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).not.toBeNull();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).toBeNull();
  });
});
