import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTION_TOAST_DURATION_MS, DEFAULT_TOAST_DURATION_MS, ToastService } from './toast.service';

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

  it('shows a success toast and auto-dismisses after 3000ms', () => {
    vi.useFakeTimers();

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

  it('shows an error toast and resets the timer when a new toast arrives', () => {
    vi.useFakeTimers();

    service.success('Link copiado');
    vi.advanceTimersByTime(2000);

    service.error('Não foi possível copiar o link');
    expect(service.current()).toEqual({
      id: 2,
      message: 'Não foi possível copiar o link',
      tone: 'error',
    });

    vi.advanceTimersByTime(2000);
    expect(service.current()?.message).toBe('Não foi possível copiar o link');

    vi.advanceTimersByTime(1000);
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
    expect(serverService.current()).toBeNull();
  });

  it('defaults to 6000ms duration when an action is provided and dismisses before invoking onAction', () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();

    service.show('3 lançamentos removidos', {
      tone: 'success',
      action: { label: ' Desfazer ', onAction: onUndo },
    });

    expect(service.current()).toEqual({
      id: 1,
      message: '3 lançamentos removidos',
      tone: 'success',
      action: { label: 'Desfazer', onAction: onUndo },
    });

    vi.advanceTimersByTime(ACTION_TOAST_DURATION_MS - 1);
    expect(service.current()?.action?.label).toBe('Desfazer');

    service.triggerAction();
    expect(service.current()).toBeNull();
    expect(onUndo).toHaveBeenCalledTimes(1);

    // Calling triggerAction again is a no-op once dismissed.
    service.triggerAction();
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('auto-dismisses an actionable toast after 6000ms when not triggered', () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();

    service.show('1 lançamento removido', {
      action: { label: 'Desfazer', onAction: onUndo },
    });

    vi.advanceTimersByTime(ACTION_TOAST_DURATION_MS);
    expect(service.current()).toBeNull();
    expect(onUndo).not.toHaveBeenCalled();
  });

  it('increments topLayerVersion only when a toast is currently active', () => {
    expect(service.topLayerVersion()).toBe(0);

    service.promoteActiveToTopLayer();
    expect(service.topLayerVersion()).toBe(0);

    service.success('Link copiado');
    service.promoteActiveToTopLayer();
    expect(service.topLayerVersion()).toBe(1);
  });
});
