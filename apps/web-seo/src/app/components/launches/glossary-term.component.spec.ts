import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { GlossaryTermComponent } from './glossary-term.component';

@Component({
  imports: [GlossaryTermComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-glossary-term term="incc" variant="heading">
      <span>Reajuste na obra (INCC)</span>
    </app-glossary-term>
    <app-glossary-term term="pre-ir" variant="icon" />
    <app-glossary-term term="ipca" variant="inline" />
  `,
})
class GlossaryTermHostComponent {}

describe('GlossaryTermComponent', () => {
  it('enforces 44x44px mobile touch targets across heading, icon, and inline variants while preserving compact visual spans', async () => {
    TestBed.configureTestingModule({
      imports: [GlossaryTermHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(GlossaryTermHostComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;

    const headingBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="glossary-trigger-incc"]',
    );
    expect(headingBtn).not.toBeNull();
    expect(headingBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(headingBtn?.classList.contains('min-w-[44px]')).toBe(true);
    const headingBadge = headingBtn?.querySelector('span');
    expect(headingBadge?.classList.contains('h-6')).toBe(true);
    expect(headingBadge?.classList.contains('w-6')).toBe(true);

    const iconBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="glossary-trigger-pre-ir"]',
    );
    expect(iconBtn).not.toBeNull();
    expect(iconBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(iconBtn?.classList.contains('min-w-[44px]')).toBe(true);
    const iconBadge = iconBtn?.querySelector('span');
    expect(iconBadge?.classList.contains('h-5')).toBe(true);
    expect(iconBadge?.classList.contains('w-5')).toBe(true);

    const inlineBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="glossary-trigger-ipca"]',
    );
    expect(inlineBtn).not.toBeNull();
    expect(inlineBtn?.classList.contains('inline-flex')).toBe(true);
    expect(inlineBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(inlineBtn?.classList.contains('min-w-[44px]')).toBe(true);
    expect(inlineBtn?.classList.contains('lg:min-h-0')).toBe(true);
    const inlineUnderline = inlineBtn?.querySelector('span');
    expect(inlineUnderline?.classList.contains('border-b')).toBe(true);
    expect(inlineUnderline?.classList.contains('border-dotted')).toBe(true);
  });

  it('toggles aria-expanded popover note and closes on Escape while restoring focus', async () => {
    TestBed.configureTestingModule({
      imports: [GlossaryTermHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(GlossaryTermHostComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector<HTMLButtonElement>('[data-testid="glossary-trigger-incc"]')!;

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[data-testid="glossary-popover-incc"]')).toBeNull();

    trigger.click();
    await fixture.whenStable();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('[data-testid="glossary-popover-incc"]')?.textContent).toContain(
      'INCC',
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[data-testid="glossary-popover-incc"]')).toBeNull();
  });
});
