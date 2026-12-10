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

  it('preserves the #como-funciona anchor with concise editorial copy and no 01/02/03 list', async () => {
    const { fixture } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const section = host.querySelector('#como-funciona');
    expect(section).not.toBeNull();
    expect(section?.querySelector('ul')).toBeNull();
    expect(section?.querySelector('ol')).toBeNull();

    const text = section?.textContent ?? '';
    expect(text).toContain('Atendimento claro em BH');
    expect(text).toContain('Plantas, metragens, previsão de entrega e valores');
    expect(text).not.toMatch(/\b0[123]\b/);
  });

  it('updates the WhatsApp message preview and href when selecting an intent chip', async () => {
    const { fixture } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(
      host.querySelectorAll<HTMLButtonElement>('#como-funciona [role="group"] button'),
    );
    expect(buttons).toHaveLength(4);
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true');

    const preview = host.querySelector('[data-testid="home-whatsapp-preview"]');
    const cta = host.querySelector<HTMLAnchorElement>('#como-funciona a[href^="https://wa.me"]');
    expect(cta).not.toBeNull();

    buttons[1]!.click();
    await fixture.whenStable();

    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(preview?.textContent).toContain('Quero simular entrada, FGTS');
    expect(cta?.href).toContain(encodeURIComponent('Quero simular entrada, FGTS'));
  });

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
    const icsButton = host.querySelector<HTMLButtonElement>(
      '[data-testid="home-whatsapp-ics-button"]',
    );
    expect(icsButton).not.toBeNull();
    expect(icsButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(icsButton?.classList.contains('border-ink-inverse/40')).toBe(true);
    expect(icsButton?.classList.contains('type-ui-label')).toBe(true);
    expect(icsButton?.classList.contains('type-ui-meta')).toBe(false);
    expect(icsButton?.classList.contains('focus-visible:outline-highlight')).toBe(false);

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
