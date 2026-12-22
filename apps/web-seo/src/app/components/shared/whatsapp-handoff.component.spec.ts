import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UTM_STORAGE_KEY } from '../../core/utm.service';
import { WhatsAppHandoffComponent } from './whatsapp-handoff.component';

describe('WhatsAppHandoffComponent', () => {
  beforeEach(() => {
    window.sessionStorage.removeItem(UTM_STORAGE_KEY);
  });

  afterEach(() => {
    window.sessionStorage.removeItem(UTM_STORAGE_KEY);
  });

  it('renders dark band mode with quoted preview above the CTA and exact wa.me text parity', async () => {
    TestBed.configureTestingModule({
      imports: [WhatsAppHandoffComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(WhatsAppHandoffComponent);
    const message = 'Olá! Quero receber plantas e valores atualizados em BH.';
    fixture.componentRef.setInput('message', message);
    fixture.componentRef.setInput('ctaLabel', 'Falar no WhatsApp');
    fixture.componentRef.setInput('tone', 'dark');
    fixture.componentRef.setInput('layout', 'band');
    fixture.componentRef.setInput('previewTestId', 'band-preview');
    fixture.componentRef.setInput('ctaTestId', 'band-cta');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const preview = root.querySelector('[data-testid="band-preview"]') as HTMLElement | null;
    const cta = root.querySelector('[data-testid="band-cta"]') as HTMLAnchorElement | null;

    expect(preview).not.toBeNull();
    expect(cta).not.toBeNull();
    expect(preview!.className).toContain('border-l-2');
    expect(preview!.className).toContain('border-highlight');
    expect(preview!.className).toContain('pl-4');
    expect(preview!.textContent?.trim()).toBe(`“${message}”`);
    expect(cta!.textContent?.trim()).toBe('Falar no WhatsApp');
    expect(cta!.getAttribute('target')).toBe('_blank');
    expect(cta!.getAttribute('rel')).toBe('noopener noreferrer');

    const decodedText = new URL(cta!.href).searchParams.get('text');
    expect(decodedText).toBe(message);
    expect(preview!.textContent?.trim()).toBe(`“${decodedText}”`);

    // Preview precedes CTA in band mode
    expect(Boolean(preview!.compareDocumentPosition(cta!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
      true,
    );
  });

  it('renders optional unquoted contextNote before the quoted preview in band mode', async () => {
    TestBed.configureTestingModule({
      imports: [WhatsAppHandoffComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(WhatsAppHandoffComponent);
    const contextNote = 'Estoril e Serrano oferecem cota elevada e ruas tranquilas.';
    const message = 'Olá! Estou comparando Estoril e Serrano em BH.';
    fixture.componentRef.setInput('message', message);
    fixture.componentRef.setInput('contextNote', contextNote);
    fixture.componentRef.setInput('ctaLabel', 'Comparar bairros no WhatsApp');
    fixture.componentRef.setInput('tone', 'dark');
    fixture.componentRef.setInput('layout', 'band');
    fixture.componentRef.setInput('previewTestId', 'bairros-preview');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const paragraphs = Array.from(root.querySelectorAll('p'));
    expect(paragraphs.length).toBe(2);
    expect(paragraphs[0].textContent?.trim()).toBe(contextNote);
    expect(paragraphs[0].getAttribute('data-testid')).toBeNull();
    expect(paragraphs[1].getAttribute('data-testid')).toBe('bairros-preview');
    expect(paragraphs[1].textContent?.trim()).toBe(`“${message}”`);
  });

  it('renders compact-below mode with CTA button first and quoted preview caption directly below', async () => {
    TestBed.configureTestingModule({
      imports: [WhatsAppHandoffComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(WhatsAppHandoffComponent);
    const message = 'Oi! Gostaria de receber as plantas e a tabela do Prime View (Estoril).';
    fixture.componentRef.setInput('message', message);
    fixture.componentRef.setInput('ctaLabel', 'Receber plantas e condições no WhatsApp');
    fixture.componentRef.setInput('tone', 'light');
    fixture.componentRef.setInput('layout', 'compact-below');
    fixture.componentRef.setInput('buttonVariant', 'primary');
    fixture.componentRef.setInput('ctaTestId', 'hero-whatsapp-cta');
    fixture.componentRef.setInput('previewTestId', 'hero-whatsapp-preview');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const cta = root.querySelector('[data-testid="hero-whatsapp-cta"]') as HTMLAnchorElement | null;
    const preview = root.querySelector(
      '[data-testid="hero-whatsapp-preview"]',
    ) as HTMLElement | null;

    expect(cta).not.toBeNull();
    expect(preview).not.toBeNull();
    expect(cta!.className).toContain('w-full');
    expect(cta!.className).toContain('min-h-[44px]');
    expect(preview!.textContent?.trim()).toBe(`“${message}”`);

    const decodedText = new URL(cta!.href).searchParams.get('text');
    expect(decodedText).toBe(message);
    expect(preview!.textContent?.trim()).toBe(`“${decodedText}”`);

    // CTA precedes preview in compact-below mode
    expect(Boolean(cta!.compareDocumentPosition(preview!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
      true,
    );
  });

  it('preserves UtmService attribution parameters in the generated wa.me link', async () => {
    window.sessionStorage.setItem(
      UTM_STORAGE_KEY,
      JSON.stringify({
        utmSource: 'instagram',
        utmMedium: 'paid',
        utmCampaign: 'prime-view-bh',
      }),
    );

    TestBed.configureTestingModule({
      imports: [WhatsAppHandoffComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(WhatsAppHandoffComponent);
    const message = 'Oi! Quero a tabela do Prime View.';
    fixture.componentRef.setInput('message', message);
    fixture.componentRef.setInput('ctaLabel', 'Abrir WhatsApp');
    fixture.componentRef.setInput('ctaTestId', 'utm-cta');
    await fixture.whenStable();

    const cta = fixture.nativeElement.querySelector(
      '[data-testid="utm-cta"]',
    ) as HTMLAnchorElement | null;
    expect(cta).not.toBeNull();

    const url = new URL(cta!.href);
    expect(url.searchParams.get('text')).toBe(message);
    expect(url.searchParams.get('utm_source')).toBe('instagram');
    expect(url.searchParams.get('utm_medium')).toBe('paid');
    expect(url.searchParams.get('utm_campaign')).toBe('prime-view-bh');
  });
});
