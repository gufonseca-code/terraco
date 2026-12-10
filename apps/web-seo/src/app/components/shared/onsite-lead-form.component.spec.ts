import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LeadService, LiveAnnouncerService, type LeadApiResponse } from '../../core';
import { OnsiteLeadFormComponent } from './onsite-lead-form.component';
import { createDefaultVisitSchedule } from './visit-schedule.helpers';

describe('OnsiteLeadFormComponent', () => {
  type SubmitLeadMock = ReturnType<
    typeof vi.fn<(payload: Record<string, unknown>) => Promise<LeadApiResponse>>
  >;

  function setup(submitImpl: SubmitLeadMock = vi.fn()): {
    fixture: ComponentFixture<OnsiteLeadFormComponent>;
    submitSpy: SubmitLeadMock;
    announceSpy: ReturnType<typeof vi.fn>;
  } {
    const announceSpy = vi.fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [OnsiteLeadFormComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LeadService,
          useValue: { submitLead: submitImpl },
        },
        {
          provide: LiveAnnouncerService,
          useValue: { announce: announceSpy },
        },
      ],
    });

    const fixture = TestBed.createComponent(OnsiteLeadFormComponent);
    fixture.componentRef.setInput('launchSlug', 'prime-view');
    fixture.componentRef.setInput('launchName', 'Prime View');
    fixture.componentRef.setInput('floorPlanTitle', '2 quartos com suíte');
    fixture.componentRef.setInput('intent', 'agendar_visita');
    fixture.componentRef.setInput('source', 'web-seo:launch-intent-strip');
    fixture.componentRef.setInput(
      'visitSchedule',
      createDefaultVisitSchedule(new Date('2026-12-10T15:00:00Z'), { decoradoDisponivel: true }),
    );
    fixture.componentRef.setInput('showIcsDownload', true);
    return { fixture, submitSpy: submitImpl, announceSpy };
  }

  it('validates required name and contact fields inline and renders /privacidade link', async () => {
    const { fixture, submitSpy } = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const privacyLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="onsite-lead-privacy-link"]',
    );
    expect(privacyLink?.getAttribute('href')).toBe('/privacidade');

    host
      .querySelector<HTMLFormElement>('[data-testid="onsite-lead-form"]')!
      .dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(submitSpy).not.toHaveBeenCalled();
    expect(host.querySelector('[data-testid="onsite-lead-name-error"]')?.textContent).toContain(
      'nome completo',
    );
    expect(host.querySelector('[data-testid="onsite-lead-contact-error"]')?.textContent).toContain(
      'e-mail válido',
    );
  });

  it('submits attached launch, floor plan, and visit schedule and renders inline confirmation with .ics download', async () => {
    const submitSpy = vi.fn<(payload: Record<string, unknown>) => Promise<LeadApiResponse>>(
      async () => ({
        ok: true,
        leadId: 'lead-999',
        preferredChannel: 'email',
        createdAtIso: '2026-12-10T18:00:00.000Z',
        notificationQueued: true,
      }),
    );
    const { fixture } = setup(submitSpy);
    const icsSpy = vi.fn();
    fixture.componentInstance.downloadIcs.subscribe(icsSpy);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const nameInput = host.querySelector<HTMLInputElement>('[data-testid="onsite-lead-name"]')!;
    const contactInput = host.querySelector<HTMLInputElement>(
      '[data-testid="onsite-lead-contact"]',
    )!;
    const noteInput = host.querySelector<HTMLTextAreaElement>('[data-testid="onsite-lead-note"]')!;

    nameInput.value = 'Ana Paula Costa';
    nameInput.dispatchEvent(new Event('input'));
    contactInput.value = 'ana.paula@exemplo.com.br';
    contactInput.dispatchEvent(new Event('input'));
    noteInput.value = 'Prefiro contato pela manhã.';
    noteInput.dispatchEvent(new Event('input'));

    host
      .querySelector<HTMLFormElement>('[data-testid="onsite-lead-form"]')!
      .dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(submitSpy).toHaveBeenCalledTimes(1);
    const sentPayload = submitSpy.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sentPayload['name']).toBe('Ana Paula Costa');
    expect(sentPayload['preferredChannel']).toBe('email');
    expect(sentPayload['contactValue']).toBe('ana.paula@exemplo.com.br');
    expect(sentPayload['launchSlug']).toBe('prime-view');
    expect(sentPayload['floorPlanTitle']).toBe('2 quartos com suíte');
    expect(sentPayload['visitSchedule']).toMatchObject({
      format: 'presencial',
      dateIso: '2026-12-11',
      window: 'manha',
    });

    const confirmation = host.querySelector('[data-testid="onsite-lead-confirmation"]');
    expect(confirmation).not.toBeNull();
    expect(confirmation?.textContent).toContain('Solicitação recebida');
    expect(confirmation?.textContent).toContain('E-mail');
    expect(confirmation?.textContent).toContain('Prime View');
    expect(confirmation?.textContent).toContain('2 quartos com suíte');

    const icsBtn = host.querySelector<HTMLButtonElement>('[data-testid="onsite-lead-ics-button"]');
    expect(icsBtn).not.toBeNull();
    icsBtn!.click();
    expect(icsSpy).toHaveBeenCalledTimes(1);
  });

  it('switches contact input mode to phone and displays actionable error on server failure', async () => {
    const submitSpy = vi.fn(async (): Promise<LeadApiResponse> => ({
      ok: false,
      code: 'RATE_LIMITED',
      message: 'Muitas solicitações em pouco tempo. Aguarde alguns minutos e tente novamente.',
    }));
    const { fixture } = setup(submitSpy);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-lead-channel="telefone"]')?.click();
    await fixture.whenStable();

    const contactInput = host.querySelector<HTMLInputElement>(
      '[data-testid="onsite-lead-contact"]',
    )!;
    expect(contactInput.type).toBe('tel');

    const nameInput = host.querySelector<HTMLInputElement>('[data-testid="onsite-lead-name"]')!;
    nameInput.value = 'Lucas Almeida';
    nameInput.dispatchEvent(new Event('input'));
    contactInput.value = '(31) 98888-7777';
    contactInput.dispatchEvent(new Event('input'));

    host
      .querySelector<HTMLFormElement>('[data-testid="onsite-lead-form"]')!
      .dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const alert = host.querySelector('[data-testid="onsite-lead-error"]');
    expect(alert?.textContent).toContain('Muitas solicitações');
  });
});
