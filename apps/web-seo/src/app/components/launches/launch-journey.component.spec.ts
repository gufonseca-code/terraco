import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LaunchFaqItem } from '../../core/lancamentos.helpers';
import { LaunchJourneyComponent } from './launch-journey.component';

const SAMPLE_FAQS: readonly LaunchFaqItem[] = [
  {
    pergunta: 'Qual é a previsão de entrega e quem constrói o Prime View?',
    resposta: 'A entrega está prevista para abril/2028 pela Novolar · Grupo Patrimar.',
  },
  {
    pergunta: 'Quais plantas e metragens estão disponíveis no Prime View?',
    resposta: 'São 7 opções de plantas entre 49,38 e 103,54 m².',
  },
  {
    pergunta: 'Onde fica o Prime View no Estoril e o que há por perto?',
    resposta:
      'Fica na Rua Paulo Piedade Campos, 2160, a 2 minutos a pé da Av. Barão Homem de Melo.',
  },
];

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
    fixture.componentRef.setInput('faqs', SAMPLE_FAQS);
    fixture.componentRef.setInput('launchName', 'Prime View');
    fixture.componentRef.setInput('bairro', 'Estoril');
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('omits the 01/02/03 Como funciona steps and renders only #perguntas-frequentes with property-specific FAQs', () => {
    expect(hostEl.querySelector('#como-funciona')).toBeNull();
    expect(hostEl.querySelector('ol')).toBeNull();
    expect(hostEl.textContent).not.toContain('Chame no WhatsApp');
    expect(hostEl.textContent).not.toContain('Como funciona');

    const section = hostEl.querySelector('#perguntas-frequentes');
    expect(section).not.toBeNull();
    expect(section?.textContent).toContain('Perguntas frequentes');
    expect(section?.textContent).toContain('Detalhes essenciais · Prime View (Estoril)');

    const triggers = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('app-faq-accordion button'),
    );
    expect(triggers).toHaveLength(SAMPLE_FAQS.length);
    expect(triggers[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(triggers[1]?.getAttribute('aria-expanded')).toBe('false');
  });

  it('cycles keyboard focus with ArrowDown, ArrowUp, Home, and End and resets expanded state when slug changes', async () => {
    const accordion = hostEl.querySelector('app-faq-accordion');
    expect(accordion).not.toBeNull();

    const triggers = Array.from(accordion!.querySelectorAll<HTMLButtonElement>('button'));
    expect(triggers).toHaveLength(3);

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

    // Click second item to expand it, then change slug to verify reset back to first item
    triggers[1]!.click();
    await fixture.whenStable();
    expect(triggers[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(triggers[1]!.getAttribute('aria-expanded')).toBe('true');

    fixture.componentRef.setInput('slug', 'horizon');
    await fixture.whenStable();
    expect(triggers[0]!.getAttribute('aria-expanded')).toBe('true');
    expect(triggers[1]!.getAttribute('aria-expanded')).toBe('false');
  });

  it('renders nothing when faqs is empty', async () => {
    fixture.componentRef.setInput('faqs', []);
    await fixture.whenStable();

    expect(hostEl.querySelector('#perguntas-frequentes')).toBeNull();
    expect(hostEl.querySelector('app-faq-accordion')).toBeNull();
  });
});
