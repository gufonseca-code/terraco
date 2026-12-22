import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TrustConciergeComponent } from './trust-concierge.component';

describe('TrustConciergeComponent', () => {
  it('renders home-whatsapp-preview matching the exact decoded wa.me text across all intents', async () => {
    TestBed.configureTestingModule({
      imports: [TrustConciergeComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(TrustConciergeComponent);
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    for (const option of component.intentOptions) {
      component.selectIntent(option.id);
      await fixture.whenStable();

      const preview = root.querySelector(
        '[data-testid="home-whatsapp-preview"]',
      ) as HTMLElement | null;
      const handoff = preview?.closest('app-whatsapp-handoff') as HTMLElement | null;
      const cta = handoff?.querySelector('a') as HTMLAnchorElement | null;

      expect(preview).not.toBeNull();
      expect(cta).not.toBeNull();
      expect(cta!.textContent?.trim()).toBe('Falar no WhatsApp');

      const decodedText = new URL(cta!.href).searchParams.get('text');
      expect(decodedText).toBe(option.message);
      expect(cta!.href).toBe(component.whatsappHref());
      expect(preview!.textContent?.trim()).toBe(`“${decodedText}”`);
    }
  });
});
