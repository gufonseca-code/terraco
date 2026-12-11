import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ERROR_TOAST_DURATION_MS,
  DEFAULT_TOAST_DURATION_MS,
  ToastService,
} from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a success toast and auto-dismisses after 4500ms', () => {
    vi.useFakeTimers();

    expect(DEFAULT_TOAST_DURATION_MS).toBe(4500);
    service.success('Link copiado');
    expect(service.current()).toEqual({
      id: 1,
      message: 'Link copiado',
      tone: 'success',
    });

    vi.advanceTimersByTime(DEFAULT_TOAST_DURATION_MS - 1);
    expect(service.current()?.message).toBe('Link copiado');

    vi.advanceTimersByTime(1);
    expect(service.current()).toBeNull();
  });

  it('shows an error toast for 6000ms and resets the timer when a new toast arrives', () => {
    vi.useFakeTimers();

    expect(DEFAULT_ERROR_TOAST_DURATION_MS).toBe(6000);
    service.success('Link copiado');
    vi.advanceTimersByTime(2000);

    service.error('Não foi possível copiar o link');
    expect(service.current()).toEqual({
      id: 2,
      message: 'Não foi possível copiar o link',
      tone: 'error',
    });

    vi.advanceTimersByTime(DEFAULT_ERROR_TOAST_DURATION_MS - 1);
    expect(service.current()?.message).toBe('Não foi possível copiar o link');

    vi.advanceTimersByTime(1);
    expect(service.current()).toBeNull();
  });

  it('pauses and resumes auto-dismiss while preserving remaining time', () => {
    vi.useFakeTimers();

    service.error('Não foi possível copiar para a área de transferência.');
    vi.advanceTimersByTime(2500);

    service.pause();
    vi.advanceTimersByTime(10000);
    expect(service.current()?.message).toBe(
      'Não foi possível copiar para a área de transferência.',
    );

    service.resume();
    vi.advanceTimersByTime(3499);
    expect(service.current()?.message).toBe(
      'Não foi possível copiar para a área de transferência.',
    );

    vi.advanceTimersByTime(1);
    expect(service.current()).toBeNull();
  });

  it('ignores blank messages and supports manual dismiss', () => {
    service.show('   ');
    expect(service.current()).toBeNull();

    service.success('Link copiado');
    expect(service.current()?.message).toBe('Link copiado');

    service.dismiss();
    expect(service.current()).toBeNull();
  });

  it('is a no-op during SSR when PLATFORM_ID is server', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });
    const serverService = TestBed.inject(ToastService);

    serverService.success('Link copiado');
    serverService.pause();
    serverService.resume();
    serverService.dismiss();
    expect(serverService.current()).toBeNull();
  });
});
