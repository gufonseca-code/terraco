import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ConsentService } from '../core/consent.service';
import { LegalPageComponent } from './legal.page';

describe('LegalPageComponent', () => {
  let fixture: ComponentFixture<LegalPageComponent>;
  let consentService: ConsentService;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      imports: [LegalPageComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    consentService = TestBed.inject(ConsentService);
    fixture = TestBed.createComponent(LegalPageComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('publishes accurate runtime disclosures on /privacidade and removes legacy inaccuracies', () => {
    const pageText = hostEl.textContent?.replace(/\s+/g, ' ') ?? '';

    expect(pageText).toContain('terraco:favoritos');
    expect(pageText).toContain('terraco-consent');
    expect(pageText).toContain('terraco_utm_v1');
    expect(pageText).toContain('wa.me');
    expect(pageText).toContain('Google Fonts');
    expect(pageText).toContain('reCAPTCHA Enterprise');
    expect(pageText).toContain('Firebase App Check');
    expect(pageText).toContain('OpenStreetMap');

    expect(pageText).not.toContain('não são enviados a nenhum servidor');
    expect(pageText).not.toContain('Isso interrompe a medição até uma nova visita');
    expect(pageText).not.toContain('nenhum outro terceiro');
  });

  it('discloses OpenStreetMap tile requests in both Section 1 and Section 4 on /privacidade', () => {
    const sections = Array.from(hostEl.querySelectorAll('section'));
    const section1 = sections.find((section) =>
      section.querySelector('h2')?.textContent?.includes('1. O que coletamos e para quê'),
    );
    const section4 = sections.find((section) =>
      section.querySelector('h2')?.textContent?.includes('4. Com quem compartilhamos'),
    );

    expect(section1).toBeDefined();
    expect(section4).toBeDefined();

    const section1Text = section1?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(section1Text).toContain('OpenStreetMap');
    expect(section1Text).toContain('mapas interativos');

    const section4Text = section4?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(section4Text).toContain('OpenStreetMap');
    expect(section4Text).toContain('tile.openstreetmap.org');
    expect(section4Text).toContain('art. 33 da LGPD');
    expect(section4Text).toContain('endereço IP');
    expect(section4Text).toContain('User-Agent');
    expect(section4Text).toContain('strict-origin-when-cross-origin');
    expect(section4Text).toContain('não definem cookies de rastreamento');
    expect(section4Text).not.toContain('nenhum outro terceiro');
  });

  it('renders an inline consent-status card inside Section 5 for privacidade and updates live status', async () => {
    const sections = Array.from(hostEl.querySelectorAll('section'));
    const section5 = sections.find((section) =>
      section.querySelector('h2')?.textContent?.includes('5. Seus direitos (LGPD, art. 18)'),
    );
    expect(section5).toBeDefined();

    const card = section5?.querySelector<HTMLElement>('[aria-label="Preferências de cookies"]');
    expect(card).not.toBeNull();

    const statusValue = card?.querySelector<HTMLElement>('[data-testid="consent-status-value"]');
    expect(statusValue?.textContent?.trim()).toBe('Não definido');

    consentService.dismiss();
    await fixture.whenStable();
    expect(statusValue?.textContent?.trim()).toBe('Não definido');

    consentService.openBanner();
    consentService.accept();
    await fixture.whenStable();
    expect(statusValue?.textContent?.trim()).toBe('Aceito');

    consentService.openBanner();
    consentService.dismiss();
    await fixture.whenStable();
    expect(statusValue?.textContent?.trim()).toBe('Aceito');

    consentService.openBanner();
    consentService.decline();
    await fixture.whenStable();
    expect(statusValue?.textContent?.trim()).toBe('Recusado');
  });

  it('reopens the consent banner when clicking Alterar preferências de cookies', async () => {
    consentService.accept();
    await fixture.whenStable();
    expect(consentService.bannerOpen()).toBe(false);

    const openBannerSpy = vi.spyOn(consentService, 'openBanner');
    const preferencesBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Alterar preferências de cookies',
    );

    expect(preferencesBtn).toBeDefined();
    expect(preferencesBtn?.className).toContain('min-h-[44px]');
    expect(preferencesBtn?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(preferencesBtn?.classList.contains('border-border-strong/70')).toBe(true);
    expect(preferencesBtn?.classList.contains('bg-surface/80')).toBe(true);
    expect(preferencesBtn?.classList.contains('bg-canvas')).toBe(false);

    preferencesBtn!.click();
    await fixture.whenStable();

    expect(openBannerSpy).toHaveBeenCalledTimes(1);
    expect(consentService.bannerOpen()).toBe(true);
    expect(consentService.bannerOpenedByUser()).toBe(true);
  });

  it('does not render the inline consent-status card when kind is termos', async () => {
    fixture.componentRef.setInput('kind', 'termos');
    await fixture.whenStable();

    expect(hostEl.querySelector('[aria-label="Preferências de cookies"]')).toBeNull();
    expect(hostEl.textContent).not.toContain('Alterar preferências de cookies');
  });
});

describe('LegalPageComponent SSR hydration parity', () => {
  it('renders a neutral server-safe consent status label on the server platform', async () => {
    TestBed.configureTestingModule({
      imports: [LegalPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });

    const fixture = TestBed.createComponent(LegalPageComponent);
    await fixture.whenStable();

    const statusValue = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="consent-status-value"]',
    );
    expect(statusValue?.textContent?.trim()).toBe('Não definido');
  });
});
