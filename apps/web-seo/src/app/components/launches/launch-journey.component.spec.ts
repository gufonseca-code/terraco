import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LaunchJourneyComponent } from './launch-journey.component';

describe('LaunchJourneyComponent', () => {
  let fixture: ComponentFixture<LaunchJourneyComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [LaunchJourneyComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LaunchJourneyComponent);
    fixture.componentRef.setInput('slug', 'prime-view');
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('renders three numbered steps without a duplicate WhatsApp link in step 01', () => {
    const steps = Array.from(hostEl.querySelectorAll('#como-funciona ol > li'));
    expect(steps).toHaveLength(3);
    expect(steps[0]?.textContent).toContain('01');
    expect(steps[0]?.textContent).toContain('Chame no WhatsApp');
    expect(steps[2]?.textContent).toContain('03');
    expect(steps[2]?.textContent).toContain('direto na página');
    expect(hostEl.querySelector('#como-funciona a')).toBeNull();
  });

  it('renders shared app-faq-accordion and cycles keyboard focus with ArrowDown, ArrowUp, Home, and End', async () => {
    const accordion = hostEl.querySelector('app-faq-accordion');
    expect(accordion).not.toBeNull();

    const triggers = Array.from(accordion!.querySelectorAll<HTMLButtonElement>('button'));
    expect(triggers.length).toBeGreaterThan(2);

    triggers[0]!.focus();
    triggers[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(triggers[1]);

    triggers[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(triggers[triggers.length - 1]);

    triggers[triggers.length - 1]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
    );
    expect(document.activeElement).toBe(triggers[triggers.length - 2]);

    triggers[triggers.length - 2]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    expect(document.activeElement).toBe(triggers[0]);

    // Verify expanded state resets when slug changes
    triggers[0]!.click();
    await fixture.whenStable();
    expect(triggers[0]!.getAttribute('aria-expanded')).toBe('true');

    fixture.componentRef.setInput('slug', 'horizon');
    await fixture.whenStable();
    expect(triggers[0]!.getAttribute('aria-expanded')).toBe('false');
  });
});
