import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { M3AccordionComponent, type M3AccordionItem } from './m3-accordion.component';

const SAMPLE_ITEMS: readonly M3AccordionItem[] = [
  { question: 'Pergunta 1', answer: 'Resposta 1' },
  { question: 'Pergunta 2', answer: 'Resposta 2' },
  { question: 'Pergunta 3', answer: 'Resposta 3' },
];

describe('M3AccordionComponent', () => {
  let fixture: ComponentFixture<M3AccordionComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [M3AccordionComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(M3AccordionComponent);
    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.componentRef.setInput('idPrefix', 'sample-faq');
    fixture.componentRef.setInput('resetKey', 'page-a');
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('toggles panels with matching ARIA and inert attributes', async () => {
    const triggers = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button'));
    const panels = Array.from(hostEl.querySelectorAll<HTMLElement>('[role="region"]'));

    expect(triggers).toHaveLength(3);
    expect(panels).toHaveLength(3);
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(triggers[0].getAttribute('aria-controls')).toBe('sample-faq-panel-0');
    expect(panels[0].hasAttribute('inert')).toBe(true);

    triggers[0].click();
    await fixture.whenStable();

    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');
    expect(panels[0].hasAttribute('inert')).toBe(false);
    expect(triggers[1].getAttribute('aria-expanded')).toBe('false');
    expect(panels[1].hasAttribute('inert')).toBe(true);

    triggers[0].click();
    await fixture.whenStable();

    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(panels[0].hasAttribute('inert')).toBe(true);
  });

  it('resets expanded state when resetKey changes', async () => {
    const triggers = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button'));
    triggers[1].click();
    await fixture.whenStable();
    expect(triggers[1].getAttribute('aria-expanded')).toBe('true');

    fixture.componentRef.setInput('resetKey', 'page-b');
    await fixture.whenStable();

    expect(triggers[1].getAttribute('aria-expanded')).toBe('false');
  });

  it('cycles keyboard focus with ArrowDown, ArrowUp, Home, and End', async () => {
    const triggers = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button'));
    triggers[0].focus();
    expect(document.activeElement).toBe(triggers[0]);

    const down = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    triggers[0].dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[1]);

    const end = new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true });
    triggers[1].dispatchEvent(end);
    expect(end.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[2]);

    const downWrap = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    triggers[2].dispatchEvent(downWrap);
    expect(downWrap.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[0]);

    const upWrap = new KeyboardEvent('keydown', {
      key: 'ArrowUp',
      bubbles: true,
      cancelable: true,
    });
    triggers[0].dispatchEvent(upWrap);
    expect(upWrap.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[2]);

    const home = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });
    triggers[2].dispatchEvent(home);
    expect(home.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[0]);
  });
});
