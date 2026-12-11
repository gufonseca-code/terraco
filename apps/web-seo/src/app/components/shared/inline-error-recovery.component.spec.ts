import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { InlineErrorRecoveryComponent } from './inline-error-recovery.component';

@Component({
  selector: 'app-inline-error-recovery-host',
  imports: [InlineErrorRecoveryComponent],
  template: `
    <app-inline-error-recovery
      heading="Não foi possível carregar os lançamentos agora"
      [headingLevel]="headingLevel()"
      message="Nossos dados estão temporariamente indisponíveis."
      [retrying]="retrying()"
      [compact]="compact()"
      cardId="resultados-lancamentos"
      cardTestId="recovery-card"
      (retry)="onRetry()"
    >
      <a href="https://wa.me/test" data-testid="secondary-action">Perguntar no WhatsApp</a>
    </app-inline-error-recovery>
  `,
})
class InlineErrorRecoveryHostComponent {
  readonly headingLevel = signal<'h2' | 'h3' | 'p'>('h2');
  readonly retrying = signal<boolean>(false);
  readonly compact = signal<boolean>(false);
  readonly onRetry = vi.fn();
}

describe('InlineErrorRecoveryComponent', () => {
  it('renders role="alert", heading, message, tonal retry button, and projected secondary actions', async () => {
    TestBed.configureTestingModule({
      imports: [InlineErrorRecoveryHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(InlineErrorRecoveryHostComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const alert = root.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.getAttribute('id')).toBe('resultados-lancamentos');
    expect(alert?.getAttribute('data-testid')).toBe('recovery-card');
    expect(root.querySelector('h2')?.textContent?.trim()).toBe(
      'Não foi possível carregar os lançamentos agora',
    );
    const eyebrow = Array.from(root.querySelectorAll('p')).find((p) =>
      p.textContent?.includes('Instabilidade temporária'),
    );
    expect(eyebrow).toBeDefined();
    expect(eyebrow?.classList.contains('uppercase')).toBe(false);
    expect(eyebrow?.classList.contains('tracking-widest')).toBe(false);
    expect(root.textContent).toContain('Instabilidade temporária');
    expect(root.textContent).toContain('Nossos dados estão temporariamente indisponíveis.');
    expect(root.querySelector('[data-testid="secondary-action"]')?.textContent?.trim()).toBe(
      'Perguntar no WhatsApp',
    );

    const retryButton = root.querySelector<HTMLButtonElement>('button');
    expect(retryButton).not.toBeNull();
    expect(retryButton?.disabled).toBe(false);
    expect(retryButton?.getAttribute('aria-busy')).toBeNull();
    expect(retryButton?.textContent?.trim()).toBe('Tentar novamente');
    expect(retryButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(retryButton?.className).toContain('min-h-[44px]');

    retryButton?.click();
    expect(fixture.componentInstance.onRetry).toHaveBeenCalledTimes(1);

    fixture.destroy();
  });

  it('disables retry button, sets aria-busy="true", and updates label while retrying', async () => {
    TestBed.configureTestingModule({
      imports: [InlineErrorRecoveryHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(InlineErrorRecoveryHostComponent);
    fixture.componentInstance.headingLevel.set('h3');
    fixture.componentInstance.retrying.set(true);
    fixture.componentInstance.compact.set(true);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h3')?.textContent?.trim()).toBe(
      'Não foi possível carregar os lançamentos agora',
    );

    const retryButton = root.querySelector<HTMLButtonElement>('button');
    expect(retryButton?.disabled).toBe(true);
    expect(retryButton?.getAttribute('aria-busy')).toBe('true');
    expect(retryButton?.textContent?.trim()).toBe('Tentando novamente…');

    fixture.destroy();
  });
});
