import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  type Lancamento,
  type LaunchFloorPlan,
  LiveAnnouncerService,
  UtmService,
} from '../../core';
import { LaunchWhatsappIntentStripComponent } from './launch-whatsapp-intent-strip.component';

const MOCK_LAUNCH: Lancamento = {
  slug: 'prime-view',
  nome: 'Prime View',
  tagline: 'Estoril',
  bairro: 'Estoril',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  endereco: 'Rua X, 100',
  visita: { decoradoDisponivel: true },
  badge: 'Lançamento',
  tags: [],
  quartos: '1 e 2 quartos',
  metragem: '49,38 a 103,54 m²',
  tipologias: 'Tipo e Garden',
  vagas: '1 e 2 vagas',
  resumo: 'Resumo',
  corCapa: 'moss',
  imagem: '/images/cover.webp',
  imagemWidth: 1024,
  imagemHeight: 614,
  imagemAlt: 'Prime View',
  diferenciais: [],
  whatsappMensagem: 'Oi!',
  published: true,
};

const MOCK_PLAN: LaunchFloorPlan = {
  id: '2q-64',
  categoria: '2 quartos',
  titulo: '2 quartos com suíte',
  metragem: '64 m²',
  quartos: '2 quartos',
  banhos: '2 banhos',
  unidades: '24 unidades',
  precoAPartirDe: 690_000,
  imagem: '/images/plantas/2q-64.webp',
  alt: 'Planta 2 quartos 64 m²',
  width: 1200,
  height: 900,
};

describe('LaunchWhatsappIntentStripComponent', () => {
  function setup(
    plan: LaunchFloorPlan | null = null,
    launch: Lancamento = MOCK_LAUNCH,
  ): ComponentFixture<LaunchWhatsappIntentStripComponent> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LaunchWhatsappIntentStripComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(LaunchWhatsappIntentStripComponent);
    fixture.componentRef.setInput('item', launch);
    fixture.componentRef.setInput('selectedPlan', plan);
    return fixture;
  }

  it('renders #contato-whatsapp section with default intent message when no plan is selected', async () => {
    const fixture = setup(null);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('section#contato-whatsapp')).not.toBeNull();
    expect(host.querySelector('[data-testid="launch-whatsapp-selected-plan"]')).toBeNull();

    const preview =
      host.querySelector('[data-testid="launch-whatsapp-preview"]')?.textContent ?? '';
    expect(preview).toContain('Prime View (Estoril)');
    expect(preview).not.toContain('2 quartos com suíte');
  });

  it('enriches live preview and WhatsApp URL with selected plan details and allows clearing plan context', async () => {
    const fixture = setup(MOCK_PLAN);
    const clearSpy = vi.fn();
    fixture.componentInstance.clearSelectedPlan.subscribe(clearSpy);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const planBanner = host.querySelector('[data-testid="launch-whatsapp-selected-plan"]');
    expect(planBanner?.textContent).toContain('2 quartos com suíte');
    expect(planBanner?.textContent).toContain('64 m²');

    const getPreview = () =>
      host.querySelector('[data-testid="launch-whatsapp-preview"]')?.textContent ?? '';
    const getHref = () =>
      decodeURIComponent(
        host.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/test"]')?.href ?? '',
      );

    expect(getPreview()).toContain('2 quartos com suíte');
    expect(getPreview()).toContain('64 m²');
    expect(getHref()).toContain('2 quartos com suíte (64 m², 24 unidades)');

    fixture.componentInstance.selectIntent('agendar_visita');
    await fixture.whenStable();
    expect(getPreview()).toContain('agendar uma visita para conhecer a planta 2 quartos com suíte');

    const clearBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="launch-whatsapp-clear-plan"]',
    );
    expect(clearBtn).not.toBeNull();
    expect(clearBtn?.classList.contains('terraco-btn')).toBe(true);
    expect(clearBtn?.classList.contains('text-ink-inverse/85')).toBe(true);
    expect(clearBtn?.classList.contains('type-ui-label')).toBe(true);
    expect(clearBtn?.classList.contains('type-ui-meta')).toBe(false);
    expect(clearBtn?.classList.contains('focus-visible:outline-highlight')).toBe(false);
    clearBtn!.click();
    await fixture.whenStable();

    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-testid="launch-whatsapp-selected-plan"]')).toBeNull();
    expect(getPreview()).not.toContain('2 quartos com suíte');
  });

  it('reveals visit schedule disclosure when Agendar visita is active and preserves selection across close and reopen', async () => {
    const fixture = setup(null);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const disclosure = host.querySelector('[data-testid="launch-whatsapp-visit-disclosure"]');
    expect(disclosure).not.toBeNull();
    expect(disclosure?.classList.contains('terraco-m3-disclosure-panel')).toBe(true);
    expect(disclosure?.getAttribute('data-expanded')).toBe('false');
    expect(disclosure?.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('[data-testid="launch-whatsapp-ics-button"]')).toBeNull();

    fixture.componentInstance.selectIntent('agendar_visita');
    await fixture.whenStable();

    expect(disclosure?.getAttribute('data-expanded')).toBe('true');
    expect(disclosure?.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('[data-testid="launch-whatsapp-ics-button"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="visit-schedule-picker"]')).not.toBeNull();
    const icsBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="launch-whatsapp-ics-button"]',
    );
    expect(icsBtn).not.toBeNull();
    expect(icsBtn?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(icsBtn?.classList.contains('border-ink-inverse/40')).toBe(true);
    expect(icsBtn?.classList.contains('type-ui-label')).toBe(true);
    expect(icsBtn?.classList.contains('type-ui-meta')).toBe(false);
    expect(icsBtn?.classList.contains('focus-visible:outline-highlight')).toBe(false);

    const dateButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-visit-date]'));
    const chosenDateIso = dateButtons[1]?.getAttribute('data-visit-date') ?? '';
    expect(chosenDateIso).not.toBe('');

    host.querySelector<HTMLButtonElement>('[data-visit-format="videochamada"]')?.click();
    dateButtons[1]?.click();
    host.querySelector<HTMLButtonElement>('[data-visit-window="tarde"]')?.click();
    await fixture.whenStable();

    const preview =
      host.querySelector('[data-testid="launch-whatsapp-preview"]')?.textContent ?? '';
    const decodedHref = decodeURIComponent(
      host.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/test"]')?.href ?? '',
    );

    expect(preview).toContain('por videochamada');
    expect(preview).toContain('da tarde (14h–17h)');
    expect(decodedHref).toContain('por videochamada');
    expect(decodedHref).toContain('da tarde (14h–17h)');

    fixture.componentInstance.selectIntent('conhecer_bairro');
    await fixture.whenStable();
    expect(disclosure?.getAttribute('data-expanded')).toBe('false');
    expect(disclosure?.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('[data-testid="launch-whatsapp-ics-button"]')).toBeNull();

    // Reopening preserves active controls, WhatsApp URL, and ICS payload
    fixture.componentInstance.selectIntent('agendar_visita');
    await fixture.whenStable();
    expect(disclosure?.getAttribute('data-expanded')).toBe('true');
    expect(disclosure?.hasAttribute('inert')).toBe(false);
    expect(
      host.querySelector('[data-visit-format="videochamada"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      host.querySelector(`[data-visit-date="${chosenDateIso}"]`)?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(host.querySelector('[data-visit-window="tarde"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );

    let capturedBlob: Blob | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation((obj: Blob | MediaSource) => {
        if (obj instanceof Blob) capturedBlob = obj;
        return 'blob:test-launch-ics';
      });
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      host.querySelector<HTMLButtonElement>('[data-testid="launch-whatsapp-ics-button"]')?.click();
      await fixture.whenStable();
      expect(capturedBlob).not.toBeNull();
      const icsText = await (capturedBlob as Blob | null)!.text();
      expect(icsText).toContain('Visita por videochamada');
      expect(icsText).toContain(chosenDateIso);
      expect(icsText).toContain('Tarde (14h–17h)');
      expect(icsText).not.toContain('Rua X');
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
    }

    // Clicking back to default format updates active state and preview
    host.querySelector<HTMLButtonElement>('[data-visit-format="presencial"]')?.click();
    await fixture.whenStable();
    expect(
      host.querySelector('[data-visit-format="presencial"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(host.querySelector('[data-testid="launch-whatsapp-preview"]')?.textContent).toContain(
      'presencial no decorado',
    );
  });

  it('resets visit schedule and resyncs picker chips when navigating to another launch slug', async () => {
    const fixture = setup(null);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selectIntent('agendar_visita');
    await fixture.whenStable();

    const dateButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-visit-date]'));
    host.querySelector<HTMLButtonElement>('[data-visit-format="videochamada"]')?.click();
    dateButtons[2]?.click();
    host.querySelector<HTMLButtonElement>('[data-visit-window="fim_de_tarde"]')?.click();
    await fixture.whenStable();

    expect(
      host.querySelector('[data-visit-format="videochamada"]')?.getAttribute('aria-pressed'),
    ).toBe('true');

    const nextLaunch: Lancamento = {
      ...MOCK_LAUNCH,
      slug: 'aurora-savassi',
      nome: 'Aurora Savassi',
      bairro: 'Savassi',
    };
    fixture.componentRef.setInput('item', nextLaunch);
    await fixture.whenStable();

    fixture.componentInstance.selectIntent('agendar_visita');
    await fixture.whenStable();

    const resetDateButtons = Array.from(
      host.querySelectorAll<HTMLButtonElement>('[data-visit-date]'),
    );
    expect(
      host.querySelector('[data-visit-format="presencial"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(resetDateButtons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('[data-visit-window="manha"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('uses neutral in-person copy on pre-launch listings without a decorated model unit', async () => {
    const preLaunch: Lancamento = {
      ...MOCK_LAUNCH,
      slug: 'brumadinho-165',
      nome: 'Brumadinho 165',
      bairro: 'Prado',
      endereco: 'Rua Brumadinho, 165, esquina com Rua Chapecó',
      badge: 'Pré-lançamento',
      visita: { decoradoDisponivel: false },
    };

    const fixture = setup(null, preLaunch);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selectIntent('agendar_visita');
    await fixture.whenStable();

    expect(host.querySelector('[data-visit-format="presencial"]')?.textContent?.trim()).toBe(
      'Atendimento presencial',
    );
    const preview =
      host.querySelector('[data-testid="launch-whatsapp-preview"]')?.textContent ?? '';
    expect(preview).toContain('visita presencial do Brumadinho 165 (Prado)');
    expect(preview).not.toContain('no decorado');
  });

  it('exposes role="status" aria-live="polite" aria-atomic="true" on preview paragraph without duplicating LiveAnnouncerService calls on chip clicks', async () => {
    const fixture = setup(MOCK_PLAN);
    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const previewEl = host.querySelector(
      '[data-testid="launch-whatsapp-preview"]',
    ) as HTMLElement | null;

    expect(previewEl).not.toBeNull();
    expect(previewEl?.getAttribute('role')).toBe('status');
    expect(previewEl?.getAttribute('aria-live')).toBe('polite');
    expect(previewEl?.getAttribute('aria-atomic')).toBe('true');

    fixture.componentInstance.selectIntent('duvida_plantas');
    await fixture.whenStable();
    expect(previewEl?.textContent).toContain('Tenho uma dúvida sobre a planta');

    fixture.componentInstance.selectIntent('agendar_visita');
    await fixture.whenStable();
    expect(previewEl?.textContent).toContain('agendar uma visita');

    fixture.componentInstance.selectIntent('conhecer_bairro');
    await fixture.whenStable();
    expect(previewEl?.textContent).toContain('localização e o entorno');

    fixture.componentInstance.onClearPlan();
    await fixture.whenStable();
    expect(previewEl?.textContent).not.toContain('2 quartos com suíte');

    expect(announceSpy).not.toHaveBeenCalled();
  });
});
