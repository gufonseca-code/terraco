import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { DEFAULT_ANNOUNCE_DEBOUNCE_MS, LiveAnnouncerService } from './live-announcer.service';

describe('LiveAnnouncerService', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('announces distinct messages immediately in the browser', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(LiveAnnouncerService);

    expect(service.message()).toBe('');

    service.announce('1 lançamento salvo.');
    expect(service.message()).toBe('1 lançamento salvo.');

    service.announce('2 lançamentos salvos.');
    expect(service.message()).toBe('2 lançamentos salvos.');
  });

  it('ignores blank or whitespace-only messages', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(LiveAnnouncerService);

    service.announce('   ');
    expect(service.message()).toBe('');
  });

  it('debounces rapid slider announcements and only commits the latest message', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(LiveAnnouncerService);

    service.announceDebounced('Parcela R$ 2.100');
    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS - 100);
    expect(service.message()).toBe('');

    service.announceDebounced('Parcela R$ 2.400');
    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS - 1);
    expect(service.message()).toBe('');

    vi.advanceTimersByTime(1);
    expect(service.message()).toBe('Parcela R$ 2.400');
  });

  it('cancels a pending debounced message when an immediate announcement arrives', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(LiveAnnouncerService);

    service.announceDebounced('Mensagem antiga do slider');
    service.announce('Mensagem imediata do chip');

    expect(service.message()).toBe('Mensagem imediata do chip');

    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS + 50);
    expect(service.message()).toBe('Mensagem imediata do chip');
  });

  it('clears and re-applies repeated identical messages across an animation frame', () => {
    let scheduledCallback: FrameRequestCallback | null = null;
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      scheduledCallback = cb;
      return 1;
    });
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(LiveAnnouncerService);

    service.announce('Filtros limpos.');
    expect(service.message()).toBe('Filtros limpos.');

    service.announce('Filtros limpos.');
    expect(service.message()).toBe('');
    expect(scheduledCallback).not.toBeNull();

    (scheduledCallback as FrameRequestCallback | null)?.(16);
    expect(service.message()).toBe('Filtros limpos.');
  });

  it('clears pending announcements and resets the message signal', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const service = TestBed.inject(LiveAnnouncerService);

    service.announce('Mensagem ativa');
    service.announceDebounced('Mensagem pendente');
    service.clear();

    expect(service.message()).toBe('');

    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS + 50);
    expect(service.message()).toBe('');
  });

  it('is a safe no-op on the server (SSR)', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });
    const service = TestBed.inject(LiveAnnouncerService);

    service.announce('Prime View salvo.');
    service.announceDebounced('Parcela estimada.');
    vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS + 50);

    expect(service.message()).toBe('');
  });
});
