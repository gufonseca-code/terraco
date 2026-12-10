import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { TrustConciergeComponent } from './trust-concierge.component';

describe('TrustConciergeComponent', () => {
  let fixture: ComponentFixture<TrustConciergeComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [TrustConciergeComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(TrustConciergeComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('preserves the #como-funciona anchor with concise editorial copy and no 01/02/03 list', () => {
    const section = hostEl.querySelector('#como-funciona');
    expect(section).not.toBeNull();
    expect(section?.querySelector('ul')).toBeNull();
    expect(section?.querySelector('ol')).toBeNull();

    const text = section?.textContent ?? '';
    expect(text).toContain('Atendimento claro em BH, no seu ritmo');
    expect(text).toContain('sem cadastro');
    expect(text).not.toMatch(/\b0[123]\b/);
  });

  it('updates the WhatsApp message preview and href when selecting an intent chip', async () => {
    const buttons = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('#como-funciona [role="group"] button'),
    );
    expect(buttons).toHaveLength(4);
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true');

    const preview = hostEl.querySelector('[data-testid="home-whatsapp-preview"]');
    const cta = hostEl.querySelector<HTMLAnchorElement>('#como-funciona a[href^="https://wa.me"]');
    expect(cta).not.toBeNull();

    buttons[2]!.click();
    await fixture.whenStable();

    expect(buttons[2]?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(preview?.textContent).toContain('agendar uma visita presencial');
    expect(cta?.href).toContain(encodeURIComponent('agendar uma visita presencial'));
  });
});
