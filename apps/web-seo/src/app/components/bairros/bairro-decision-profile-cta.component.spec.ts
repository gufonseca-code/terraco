import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { BAIRROS_BH } from '../../core/bairros.data';
import { BairrosService } from '../../core/bairros.service';
import { UtmService } from '../../core/utm.service';
import { BairroDecisionProfileCtaComponent } from './bairro-decision-profile-cta.component';

describe('BairroDecisionProfileCtaComponent', () => {
  it('exposes role="status" aria-live="polite" aria-atomic="true" on the preview paragraph and updates copy when activating profile chips', async () => {
    TestBed.configureTestingModule({
      imports: [BairroDecisionProfileCtaComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: BairrosService,
          useValue: {
            bairros: signal([...BAIRROS_BH]),
          },
        },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairroDecisionProfileCtaComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const previewEl = host.querySelector(
      '[data-testid="bairros-whatsapp-preview"]',
    ) as HTMLElement | null;

    expect(previewEl).not.toBeNull();
    expect(previewEl?.getAttribute('role')).toBe('status');
    expect(previewEl?.getAttribute('aria-live')).toBe('polite');
    expect(previewEl?.getAttribute('aria-atomic')).toBe('true');
    expect(previewEl?.textContent).toContain('Estoril e Serrano');

    const chips = Array.from(
      host.querySelectorAll<HTMLButtonElement>('[role="group"] button[aria-pressed]'),
    );
    expect(chips).toHaveLength(3);

    chips[1]?.click();
    await fixture.whenStable();
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(previewEl?.textContent).toContain('Prado e Santa Efigênia');

    chips[2]?.click();
    await fixture.whenStable();
    expect(chips[2]?.getAttribute('aria-pressed')).toBe('true');
    expect(previewEl?.textContent).toContain('Buritis e o entorno imediato do Estoril');
  });
});
