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
      host.querySelectorAll<HTMLButtonElement>(
        '#como-funciona [role="group"][aria-label="Assunto para conversa no WhatsApp"] button',
      ),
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

  it('keeps visit schedule disclosure collapsed with inert and hides ICS button for non-visit intents', async () => {
    const { fixture } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const disclosure = host.querySelector('[data-testid="home-visit-disclosure"]');
    expect(disclosure).not.toBeNull();
    expect(disclosure?.classList.contains('terraco-m3-disclosure-panel')).toBe(true);
    expect(disclosure?.getAttribute('data-expanded')).toBe('false');
    expect(disclosure?.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('[data-testid="home-whatsapp-ics-button"]')).toBeNull();
  });

  it('reveals dark-tone visit picker when Agendar visita is selected and preserves selection across close and reopen', async () => {
    const { fixture, announceSpy } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const disclosure = host.querySelector('[data-testid="home-visit-disclosure"]');
    fixture.componentInstance.selectIntent('visita');
    await fixture.whenStable();

    expect(disclosure?.getAttribute('data-expanded')).toBe('true');
    expect(disclosure?.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('[data-testid="home-whatsapp-ics-button"]')).not.toBeNull();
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

    const dateButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-visit-date]'));
    const chosenDateIso = dateButtons[2]?.getAttribute('data-visit-date') ?? '';
    expect(chosenDateIso).not.toBe('');

    host.querySelector<HTMLButtonElement>('[data-visit-format="videochamada"]')?.click();
    dateButtons[2]?.click();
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

    // Switching back to another intent collapses the disclosure with inert
    fixture.componentInstance.selectIntent('simulacao');
    await fixture.whenStable();
    expect(disclosure?.getAttribute('data-expanded')).toBe('false');
    expect(disclosure?.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('[data-testid="home-whatsapp-ics-button"]')).toBeNull();

    // Reopening preserves the exact active format, date, period, WhatsApp URL, and ICS payload
    fixture.componentInstance.selectIntent('visita');
    await fixture.whenStable();
    expect(disclosure?.getAttribute('data-expanded')).toBe('true');
    expect(disclosure?.hasAttribute('inert')).toBe(false);
    expect(
      host.querySelector('[data-visit-format="videochamada"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      host.querySelector(`[data-visit-date="${chosenDateIso}"]`)?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      host.querySelector('[data-visit-window="fim_de_tarde"]')?.getAttribute('aria-pressed'),
    ).toBe('true');

    let capturedBlob: Blob | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation((obj: Blob | MediaSource) => {
        if (obj instanceof Blob) capturedBlob = obj;
        return 'blob:test-ics';
      });
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      host.querySelector<HTMLButtonElement>('[data-testid="home-whatsapp-ics-button"]')?.click();
      await fixture.whenStable();
      expect(capturedBlob).not.toBeNull();
      const icsText = await (capturedBlob as Blob | null)!.text();
      expect(icsText).toContain('Visita por videochamada');
      expect(icsText).toContain(chosenDateIso);
      expect(icsText).toContain('Fim de tarde (17h–19h)');
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
    }

    // Clicking back to default format immediately updates active button and preview
    host.querySelector<HTMLButtonElement>('[data-visit-format="presencial"]')?.click();
    await fixture.whenStable();
    const inPersonBtn = host.querySelector('[data-visit-format="presencial"]');
    expect(inPersonBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(inPersonBtn?.textContent?.trim()).toBe('Atendimento presencial');
    const updatedPreview =
      host.querySelector('[data-testid="home-whatsapp-preview"]')?.textContent ?? '';
    expect(updatedPreview).toContain('visita presencial em um lançamento do Terraço em BH');
    expect(updatedPreview).not.toContain('no decorado');
    expect(
      host.querySelector('[data-testid="visit-picker-confirmation-notice"]')?.textContent,
    ).toContain('WhatsApp, e-mail ou telefone');
  });

  it('switches between WhatsApp and Solicitar no site while preserving visit schedule context', async () => {
    const { fixture } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selectIntent('visita');
    await fixture.whenStable();

    const onsiteBtn = host.querySelector<HTMLButtonElement>('[data-testid="home-channel-onsite"]');
    expect(onsiteBtn).not.toBeNull();
    onsiteBtn!.click();
    await fixture.whenStable();

    expect(host.querySelector('[data-testid="onsite-lead-form"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="home-whatsapp-preview"]')).toBeNull();
    expect(host.querySelector('[data-testid="onsite-lead-pre-ics-button"]')).not.toBeNull();
  });
});
