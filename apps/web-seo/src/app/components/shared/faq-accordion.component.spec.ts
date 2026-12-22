import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FaqAccordionComponent, type FaqAccordionItem } from './faq-accordion.component';

const SAMPLE_ITEMS: readonly FaqAccordionItem[] = [
  {
    question: 'Como funciona o atendimento?',
    answer: 'Você fala direto com o corretor pelo WhatsApp.',
  },
  {
    question: 'Preciso fazer cadastro?',
    answer: 'Não pedimos formulário nem cadastro prévio.',
  },
  {
    question: 'A visita tem compromisso?',
    answer: 'Não, o agendamento é opcional e sem compromisso.',
  },
];

describe('FaqAccordionComponent', () => {
  function setup(
    items: readonly FaqAccordionItem[] = SAMPLE_ITEMS,
    options?: { triggerIdPrefix?: string; panelIdPrefix?: string; resetKey?: unknown },
  ) {
    TestBed.configureTestingModule({
      imports: [FaqAccordionComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(FaqAccordionComponent);
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('triggerIdPrefix', options?.triggerIdPrefix ?? 'faq-trigger-bh');
    fixture.componentRef.setInput('panelIdPrefix', options?.panelIdPrefix ?? 'faq-panel-bh');
    if (options && 'resetKey' in options) {
      fixture.componentRef.setInput('resetKey', options.resetKey);
    }
    return fixture;
  }

  it('renders ARIA wiring, DOM IDs, and inert panels collapsed by default', async () => {
    const fixture = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const group = host.querySelector('.terraco-m3-accordion-group');
    const items = Array.from(host.querySelectorAll('.terraco-m3-accordion-item'));
    const triggers = Array.from(host.querySelectorAll('button')) as HTMLButtonElement[];
    const panels = Array.from(host.querySelectorAll('[role="region"]')) as HTMLElement[];

    expect(group).not.toBeNull();
    expect(items.length).toBe(3);
    expect(triggers.length).toBe(3);
    expect(panels.length).toBe(3);

    triggers.forEach((trigger, index) => {
      expect(trigger.id).toBe(`faq-trigger-bh-${index}`);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(trigger.getAttribute('aria-controls')).toBe(`faq-panel-bh-${index}`);
      expect(trigger.textContent?.trim()).toBe(SAMPLE_ITEMS[index].question);
    });

    panels.forEach((panel, index) => {
      expect(panel.id).toBe(`faq-panel-bh-${index}`);
      expect(panel.getAttribute('aria-labelledby')).toBe(`faq-trigger-bh-${index}`);
      expect(panel.hasAttribute('inert')).toBe(true);
      expect(panel.textContent?.trim()).toBe(SAMPLE_ITEMS[index].answer);
    });

    items.forEach((item) => {
      expect(item.getAttribute('data-expanded')).toBe('false');
    });
  });

  it('toggles expansion state, aria-expanded, data-expanded, and inert on click', async () => {
    const fixture = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const items = Array.from(host.querySelectorAll('.terraco-m3-accordion-item'));
    const triggers = Array.from(host.querySelectorAll('button')) as HTMLButtonElement[];
    const panels = Array.from(host.querySelectorAll('[role="region"]')) as HTMLElement[];

    triggers[0].click();
    await fixture.whenStable();

    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');
    expect(items[0].getAttribute('data-expanded')).toBe('true');
    expect(panels[0].hasAttribute('inert')).toBe(false);
    expect(triggers[1].getAttribute('aria-expanded')).toBe('false');
    expect(panels[1].hasAttribute('inert')).toBe(true);

    triggers[2].click();
    await fixture.whenStable();

    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(items[0].getAttribute('data-expanded')).toBe('false');
    expect(panels[0].hasAttribute('inert')).toBe(true);
    expect(triggers[2].getAttribute('aria-expanded')).toBe('true');
    expect(items[2].getAttribute('data-expanded')).toBe('true');
    expect(panels[2].hasAttribute('inert')).toBe(false);

    triggers[2].click();
    await fixture.whenStable();

    expect(triggers[2].getAttribute('aria-expanded')).toBe('false');
    expect(items[2].getAttribute('data-expanded')).toBe('false');
    expect(panels[2].hasAttribute('inert')).toBe(true);
  });

  it('moves focus across triggers with ArrowDown, ArrowUp, Home, and End', async () => {
    const fixture = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const triggers = Array.from(host.querySelectorAll('button')) as HTMLButtonElement[];
    const focusSpies = triggers.map((trigger) => vi.spyOn(trigger, 'focus'));

    const dispatchKey = (trigger: HTMLButtonElement, key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      trigger.dispatchEvent(event);
      return event;
    };

    const downFromFirst = dispatchKey(triggers[0], 'ArrowDown');
    expect(downFromFirst.defaultPrevented).toBe(true);
    expect(focusSpies[1]).toHaveBeenCalledTimes(1);

    const downWrap = dispatchKey(triggers[2], 'ArrowDown');
    expect(downWrap.defaultPrevented).toBe(true);
    expect(focusSpies[0]).toHaveBeenCalledTimes(1);

    const upWrap = dispatchKey(triggers[0], 'ArrowUp');
    expect(upWrap.defaultPrevented).toBe(true);
    expect(focusSpies[2]).toHaveBeenCalledTimes(1);

    const homeKey = dispatchKey(triggers[2], 'Home');
    expect(homeKey.defaultPrevented).toBe(true);
    expect(focusSpies[0]).toHaveBeenCalledTimes(2);

    const endKey = dispatchKey(triggers[0], 'End');
    expect(endKey.defaultPrevented).toBe(true);
    expect(focusSpies[2]).toHaveBeenCalledTimes(2);
  });

  it('does not prevent default or throw on keydown when items has a single entry', async () => {
    const fixture = setup([SAMPLE_ITEMS[0]]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector('button') as HTMLButtonElement;
    const focusSpy = vi.spyOn(trigger, 'focus');

    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      trigger.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }

    expect(focusSpy).not.toHaveBeenCalled();
  });

  it('collapses any expanded item when resetKey changes', async () => {
    const fixture = setup(SAMPLE_ITEMS, { resetKey: 'estoril' });
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const triggers = Array.from(host.querySelectorAll('button')) as HTMLButtonElement[];
    const panels = Array.from(host.querySelectorAll('[role="region"]')) as HTMLElement[];

    triggers[1].click();
    await fixture.whenStable();
    expect(triggers[1].getAttribute('aria-expanded')).toBe('true');
    expect(panels[1].hasAttribute('inert')).toBe(false);

    fixture.componentRef.setInput('resetKey', 'buritis');
    await fixture.whenStable();

    expect(triggers[1].getAttribute('aria-expanded')).toBe('false');
    expect(panels[1].hasAttribute('inert')).toBe(true);
  });
});
