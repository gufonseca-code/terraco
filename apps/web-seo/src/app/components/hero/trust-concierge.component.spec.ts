import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LiveAnnouncerService } from '../../core/live-announcer.service';
import { UtmService } from '../../core/utm.service';
import { TrustConciergeComponent } from './trust-concierge.component';

describe('TrustConciergeComponent', () => {
  function setup(): {
    fixture: ComponentFixture<TrustConciergeComponent>;
    announceSpy: ReturnType<typeof vi.fn>;
  } {
    const announceSpy = vi.fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TrustConciergeComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) =>
              `https://wa.me/test?text=${encodeURIComponent(msg)}&utm_source=google`,
          },
        },
        {
          provide: LiveAnnouncerService,
          useValue: {
            announce: announceSpy,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(TrustConciergeComponent);
    return { fixture, announceSpy };
  }

  it('hides visit schedule picker and ICS button for non-visit intents', async () => {
    const { fixture } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="visit-schedule-picker"]')).toBeNull();
    expect(host.querySelector('[data-testid="home-whatsapp-ics-button"]')).toBeNull();
  });

  it('reveals dark-tone visit picker when Agendar visita is selected and updates WhatsApp URL with UTM params', async () => {
    const { fixture, announceSpy } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selectIntent('visita');
    await fixture.whenStable();

    expect(host.querySelector('[data-testid="visit-schedule-picker"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="home-whatsapp-ics-button"]')).not.toBeNull();

    host.querySelector<HTMLButtonElement>('[data-visit-format="videochamada"]')?.click();
    host.querySelector<HTMLButtonElement>('[data-visit-window="fim_de_tarde"]')?.click();
    await fixture.whenStable();

    const preview = host.querySelector('[data-testid="home-whatsapp-preview"]')?.textContent ?? '';
    expect(preview).toContain('por videochamada');
    expect(preview).toContain('do fim de tarde (17h–19h)');

    const href = host.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/test"]')?.href ?? '';
    expect(href).toContain('utm_source=google');
    expect(decodeURIComponent(href)).toContain('por videochamada');
    expect(decodeURIComponent(href)).toContain('do fim de tarde (17h–19h)');
    expect(announceSpy).toHaveBeenCalled();

    // Switching back to another intent hides the scheduling controls
    fixture.componentInstance.selectIntent('simulacao');
    await fixture.whenStable();
    expect(host.querySelector('[data-testid="visit-schedule-picker"]')).toBeNull();
    expect(host.querySelector('[data-testid="home-whatsapp-ics-button"]')).toBeNull();
  });
});
