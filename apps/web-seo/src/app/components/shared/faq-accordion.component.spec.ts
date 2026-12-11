import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaqAccordionComponent, type FaqAccordionItem } from './faq-accordion.component';

const SAMPLE_ITEMS: readonly FaqAccordionItem[] = [
  {
    question: 'Como funciona o atendimento?',
    answer: 'Você fala direto no WhatsApp com o corretor responsável.',
  },
  {
    question: 'Qual o valor de entrada?',
    answer: 'Depende da tipologia e da tabela vigente do lançamento.',
  },
  {
    question: 'A visita tem compromisso?',
    answer: 'Não, a visita é agendada apenas se você quiser conhecer o imóvel.',
  },
];

describe('FaqAccordionComponent', () => {
  let fixture: ComponentFixture<FaqAccordionComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [FaqAccordionComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(FaqAccordionComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    fixture.componentRef.setInput('items', SAMPLE_ITEMS);
    fixture.componentRef.setInput('idPrefix', 'faq-test');
    fixture.componentRef.setInput('resetKey', 'prime-view');
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('renders all items collapsed by default with linked ARIA attributes and inert panels', () => {
    const triggers = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button[id]'));
    const panels = Array.from(hostEl.querySelectorAll<HTMLElement>('[role="region"]'));

    expect(triggers.length).toBe(3);
    expect(panels.length).toBe(3);

    triggers.forEach((trigger, index) => {
      expect(trigger.id).toBe(`faq-test-trigger-${index}`);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(trigger.getAttribute('aria-controls')).toBe(`faq-test-panel-${index}`);

      const panel = panels[index]!;
      expect(panel.id).toBe(`faq-test-panel-${index}`);
      expect(panel.getAttribute('aria-labelledby')).toBe(`faq-test-trigger-${index}`);
      expect(panel.hasAttribute('inert')).toBe(true);
    });
  });

  it('toggles expanded state, data-expanded, and inert attribute on click', async () => {
    const triggers = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button[id]'));
    const items = Array.from(hostEl.querySelectorAll<HTMLElement>('.terraco-m3-accordion-item'));
    const panels = Array.from(hostEl.querySelectorAll<HTMLElement>('[role="region"]'));

    triggers[0]!.click();
    await fixture.whenStable();

    expect(triggers[0]!.getAttribute('aria-expanded')).toBe('true');
    expect(items[0]!.getAttribute('data-expanded')).toBe('true');
    expect(panels[0]!.hasAttribute('inert')).toBe(false);
    expect(panels[1]!.hasAttribute('inert')).toBe(true);

    // Clicking another item switches the expanded panel
    triggers[2]!.click();
    await fixture.whenStable();

    expect(triggers[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(panels[0]!.hasAttribute('inert')).toBe(true);
    expect(triggers[2]!.getAttribute('aria-expanded')).toBe('true');
    expect(panels[2]!.hasAttribute('inert')).toBe(false);

    // Clicking the currently open item collapses it
    triggers[2]!.click();
    await fixture.whenStable();

    expect(triggers[2]!.getAttribute('aria-expanded')).toBe('false');
    expect(panels[2]!.hasAttribute('inert')).toBe(true);
  });

  it('resets expanded item when resetKey changes', async () => {
    const triggers = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button[id]'));
    const panels = Array.from(hostEl.querySelectorAll<HTMLElement>('[role="region"]'));

    triggers[1]!.click();
    await fixture.whenStable();
    expect(triggers[1]!.getAttribute('aria-expanded')).toBe('true');
    expect(panels[1]!.hasAttribute('inert')).toBe(false);

    fixture.componentRef.setInput('resetKey', 'upside-square');
    await fixture.whenStable();

    expect(triggers[1]!.getAttribute('aria-expanded')).toBe('false');
    expect(panels[1]!.hasAttribute('inert')).toBe(true);
    expect(fixture.componentInstance.expandedIndex()).toBeNull();
  });

  it('moves focus across triggers with ArrowDown, ArrowUp, Home, and End keys', () => {
    const triggers = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button[id]'));

    triggers[0]!.focus();
    const downEvent = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    triggers[0]!.dispatchEvent(downEvent);
    expect(downEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[1]);

    // End moves to last trigger
    const endEvent = new KeyboardEvent('keydown', {
      key: 'End',
      bubbles: true,
      cancelable: true,
    });
    triggers[1]!.dispatchEvent(endEvent);
    expect(endEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[2]);

    // ArrowDown from last wraps to first
    const wrapDownEvent = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    triggers[2]!.dispatchEvent(wrapDownEvent);
    expect(wrapDownEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[0]);

    // ArrowUp from first wraps to last
    const wrapUpEvent = new KeyboardEvent('keydown', {
      key: 'ArrowUp',
      bubbles: true,
      cancelable: true,
    });
    triggers[0]!.dispatchEvent(wrapUpEvent);
    expect(wrapUpEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[2]);

    // Home moves to first trigger
    const homeEvent = new KeyboardEvent('keydown', {
      key: 'Home',
      bubbles: true,
      cancelable: true,
    });
    triggers[2]!.dispatchEvent(homeEvent);
    expect(homeEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(triggers[0]);
  });

  it('does not preventDefault on arrow keys when only one item is rendered', async () => {
    fixture.componentRef.setInput('items', [SAMPLE_ITEMS[0]]);
    await fixture.whenStable();

    const trigger = hostEl.querySelector<HTMLButtonElement>('button[id]')!;
    trigger.focus();
    const downEvent = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    trigger.dispatchEvent(downEvent);

    expect(downEvent.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('omits inert on closed panels during SSR while preserving aria-expanded semantics', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [FaqAccordionComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const serverFixture = TestBed.createComponent(FaqAccordionComponent);
    serverFixture.componentRef.setInput('items', SAMPLE_ITEMS);
    serverFixture.componentRef.setInput('idPrefix', 'faq-ssr');
    serverFixture.componentRef.setInput('defaultExpandedIndex', 0);
    await serverFixture.whenStable();

    const root = serverFixture.nativeElement as HTMLElement;
    const triggers = Array.from(root.querySelectorAll<HTMLButtonElement>('button[id]'));
    const panels = Array.from(root.querySelectorAll<HTMLElement>('[role="region"]'));

    expect(triggers[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(triggers[1]?.getAttribute('aria-expanded')).toBe('false');
    expect(triggers[2]?.getAttribute('aria-expanded')).toBe('false');

    for (const panel of panels) {
      expect(panel.hasAttribute('inert')).toBe(false);
    }
    serverFixture.destroy();
  });
});
