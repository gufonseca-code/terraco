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
});
