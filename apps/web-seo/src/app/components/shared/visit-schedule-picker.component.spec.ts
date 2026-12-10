import { ɵgetDOM, ɵsetRootDomAdapter } from '@angular/common';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { describe, expect, it } from 'vitest';
import { VisitSchedulePickerComponent } from './visit-schedule-picker.component';
import {
  type VisitScheduleSelection,
  VISIT_FORMAT_OPTIONS,
  VISIT_WINDOW_OPTIONS,
  generateUpcomingVisitDates,
} from './visit-schedule.helpers';

@Component({
  selector: 'app-ssr-visit-picker-host',
  imports: [VisitSchedulePickerComponent],
  template: '<app-visit-schedule-picker tone="light" [referenceDate]="refDate" />',
})
class SsrVisitPickerHostComponent {
  readonly refDate = new Date('2026-12-10T15:00:00Z');
}

describe('VisitSchedulePickerComponent', () => {
  function setup(
    tone: 'dark' | 'light' = 'dark',
    referenceDate: Date = new Date('2026-12-10T15:00:00Z'),
  ): ComponentFixture<VisitSchedulePickerComponent> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [VisitSchedulePickerComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(VisitSchedulePickerComponent);
    fixture.componentRef.setInput('tone', tone);
    fixture.componentRef.setInput('referenceDate', referenceDate);
    return fixture;
  }

  it('renders 2 formats, 7 dates, and 3 time windows with accessible group labels and defaults', async () => {
    const fixture = setup('dark');
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const formatButtons = host.querySelectorAll('[data-visit-format]');
    const dateButtons = host.querySelectorAll('[data-visit-date]');
    const windowButtons = host.querySelectorAll('[data-visit-window]');

    expect(formatButtons).toHaveLength(2);
    expect(dateButtons).toHaveLength(7);
    expect(windowButtons).toHaveLength(3);

    expect(formatButtons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(formatButtons[0]?.textContent?.trim()).toBe('Presencial no decorado');
    expect(dateButtons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(dateButtons[0]?.textContent?.trim()).toBe('Amanhã, Sex 11');
    expect(windowButtons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(windowButtons[0]?.textContent?.trim()).toBe('Manhã (09h–12h)');
  });

  it('emits updated schedule selection when format, date, or time window chips are clicked', async () => {
    const fixture = setup('light');
    const emissions: VisitScheduleSelection[] = [];
    fixture.componentInstance.scheduleChange.subscribe((selection) => emissions.push(selection));
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-visit-format="videochamada"]')?.click();
    await fixture.whenStable();

    host.querySelector<HTMLButtonElement>('[data-visit-date="2026-12-12"]')?.click();
    await fixture.whenStable();

    host.querySelector<HTMLButtonElement>('[data-visit-window="tarde"]')?.click();
    await fixture.whenStable();

    expect(emissions).toHaveLength(3);
    expect(emissions[2]).toMatchObject({
      format: { key: 'videochamada', label: 'Videochamada' },
      date: { isoDate: '2026-12-12', label: 'Sáb 12' },
      window: { key: 'tarde', label: 'Tarde (14h–17h)' },
    });
  });

  it('derives active state from controlled schedule input and allows clicking back to default options', async () => {
    const refDate = new Date('2026-12-10T15:00:00Z');
    const dates = generateUpcomingVisitDates(refDate, 7);
    const controlledSelection: VisitScheduleSelection = {
      format: VISIT_FORMAT_OPTIONS[1]!,
      date: dates[1]!,
      window: VISIT_WINDOW_OPTIONS[1]!,
    };

    const fixture = setup('light', refDate);
    fixture.componentRef.setInput('schedule', controlledSelection);
    const emissions: VisitScheduleSelection[] = [];
    fixture.componentInstance.scheduleChange.subscribe((selection) => {
      emissions.push(selection);
      fixture.componentRef.setInput('schedule', selection);
    });
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(
      host.querySelector('[data-visit-format="videochamada"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      host.querySelector('[data-visit-format="presencial"]')?.getAttribute('aria-pressed'),
    ).toBe('false');
    expect(host.querySelector('[data-visit-date="2026-12-12"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(host.querySelector('[data-visit-window="tarde"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );

    // Clicking back to default options must emit and update active state (no dead clicks)
    host.querySelector<HTMLButtonElement>('[data-visit-format="presencial"]')?.click();
    await fixture.whenStable();
    host.querySelector<HTMLButtonElement>('[data-visit-date="2026-12-11"]')?.click();
    await fixture.whenStable();
    host.querySelector<HTMLButtonElement>('[data-visit-window="manha"]')?.click();
    await fixture.whenStable();

    expect(emissions).toHaveLength(3);
    expect(emissions[0]).toMatchObject({
      format: { key: 'presencial' },
      date: { isoDate: '2026-12-12' },
      window: { key: 'tarde' },
    });
    expect(emissions[1]).toMatchObject({
      format: { key: 'presencial' },
      date: { isoDate: '2026-12-11' },
      window: { key: 'tarde' },
    });
    expect(emissions[2]).toMatchObject({
      format: { key: 'presencial' },
      date: { isoDate: '2026-12-11' },
      window: { key: 'manha' },
    });
    expect(
      host.querySelector('[data-visit-format="presencial"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(host.querySelector('[data-visit-date="2026-12-11"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(host.querySelector('[data-visit-window="manha"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('renders Formato da visita and Período with M3 connected button groups and Melhor dia with chips in dark and light tones', async () => {
    for (const tone of ['dark', 'light'] as const) {
      const fixture = setup(tone);
      await fixture.whenStable();

      const host = fixture.nativeElement as HTMLElement;
      const formatGroup = host.querySelector('[data-testid="visit-picker-format-group"]');
      const dateGroup = host.querySelector('[data-testid="visit-picker-date-group"]');
      const windowGroup = host.querySelector('[data-testid="visit-picker-window-group"]');

      expect(formatGroup?.classList.contains('terraco-m3-group')).toBe(true);
      expect(windowGroup?.classList.contains('terraco-m3-group')).toBe(true);
      expect(dateGroup?.classList.contains('terraco-m3-group')).toBe(false);

      const formatButtons = Array.from(host.querySelectorAll('[data-visit-format]'));
      const dateButtons = Array.from(host.querySelectorAll('[data-visit-date]'));
      const windowButtons = Array.from(host.querySelectorAll('[data-visit-window]'));

      expect(formatButtons.every((btn) => btn.classList.contains('terraco-m3-group-item'))).toBe(
        true,
      );
      expect(windowButtons.every((btn) => btn.classList.contains('terraco-m3-group-item'))).toBe(
        true,
      );
      expect(dateButtons.every((btn) => btn.classList.contains('terraco-m3-chip'))).toBe(true);
    }
  });

  it('renders cleanly during SSR without browser globals', async () => {
    const previousDomAdapter = ɵgetDOM();
    try {
      const html = await renderApplication(
        (context) =>
          bootstrapApplication(
            SsrVisitPickerHostComponent,
            {
              providers: [provideServerRendering(), provideZonelessChangeDetection()],
            },
            context,
          ),
        {
          document:
            '<!doctype html><html><body><app-ssr-visit-picker-host></app-ssr-visit-picker-host></body></html>',
          url: '/',
        },
      );

      expect(html).toContain('Formato da visita');
      expect(html).toContain('Presencial no decorado');
      expect(html).toContain('Amanhã, Sex 11');
      expect(html).toContain('Manhã (09h–12h)');
    } finally {
      ɵsetRootDomAdapter(previousDomAdapter);
    }
  });
});
