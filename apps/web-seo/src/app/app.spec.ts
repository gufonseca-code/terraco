import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app';
import { LiveAnnouncerService } from './core/live-announcer.service';

describe('AppComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
  });

  it('renders a persistent sr-only role="status" live region on initial load', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await fixture.whenStable();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="live-announcer-status"]',
    ) as HTMLElement | null;

    expect(statusRegion).not.toBeNull();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.classList.contains('sr-only')).toBe(true);
    expect(statusRegion?.textContent?.trim()).toBe('');
  });

  it('reflects LiveAnnouncerService announcements in the persistent root status region', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    await fixture.whenStable();

    liveAnnouncer.announce('Prime View salvo nos favoritos. 1 lançamento salvo.');
    await fixture.whenStable();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="live-announcer-status"]',
    ) as HTMLElement | null;

    expect(statusRegion?.textContent?.trim()).toBe(
      'Prime View salvo nos favoritos. 1 lançamento salvo.',
    );
  });
});
