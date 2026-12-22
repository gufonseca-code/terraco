import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type JourneyDestination, NextJourneyComponent } from './next-journey.component';

const SAMPLE_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Ver lançamentos em BH',
    description: 'Explore os empreendimentos disponíveis com plantas e valores de referência.',
    actionLabel: 'Abrir catálogo',
    route: '/lancamentos',
  },
  {
    title: 'Voltar para o início',
    description: 'Use a busca rápida por bairro ou lançamento direto da página inicial.',
    actionLabel: 'Ir para a Home',
    route: '/',
  },
  {
    title: 'Guias de bairros em BH',
    description: 'Conheça mobilidade, rotina e lançamentos nos principais bairros.',
    actionLabel: 'Explorar bairros',
    route: '/bairros',
  },
];

describe('NextJourneyComponent', () => {
  async function setup(
    destinations: readonly JourneyDestination[],
    variant: 'cards' | 'editorial' = 'cards',
  ) {
    TestBed.configureTestingModule({
      imports: [NextJourneyComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(NextJourneyComponent);
    fixture.componentRef.setInput('destinations', destinations);
    fixture.componentRef.setInput('variant', variant);
    await fixture.whenStable();
    return fixture;
  }

  it('renders a mobile horizontal snap rail below sm when cards variant has 3 or more destinations', async () => {
    const fixture = await setup(SAMPLE_DESTINATIONS, 'cards');
    const host = fixture.nativeElement as HTMLElement;
    const nav = host.querySelector('nav');
    const cards = Array.from(host.querySelectorAll('nav a'));

    expect(nav).not.toBeNull();
    expect(nav!.className).toContain('terraco-no-scrollbar');
    expect(nav!.className).toContain('overflow-x-auto');
    expect(nav!.className).toContain('snap-x');
    expect(nav!.className).toContain('snap-mandatory');
    expect(nav!.className).toContain('-mx-4');
    expect(nav!.className).toContain('px-4');
    expect(nav!.className).toContain('scroll-px-4');
    expect(nav!.className).toContain('sm:grid');
    expect(nav!.className).toContain('sm:grid-cols-2');
    expect(nav!.className).toContain('lg:grid-cols-3');

    expect(cards.length).toBe(3);
    for (const card of cards) {
      expect(card.className).toContain('w-[82vw]');
      expect(card.className).toContain('max-w-[332px]');
      expect(card.className).toContain('shrink-0');
      expect(card.className).toContain('snap-start');
      expect(card.className).toContain('sm:w-auto');
      expect(card.className).toContain('sm:max-w-none');
    }
  });

  it('keeps standard grid layout when cards variant has 2 destinations', async () => {
    const fixture = await setup(SAMPLE_DESTINATIONS.slice(0, 2), 'cards');
    const host = fixture.nativeElement as HTMLElement;
    const nav = host.querySelector('nav');
    const cards = Array.from(host.querySelectorAll('nav a'));

    expect(nav).not.toBeNull();
    expect(nav!.className).toContain('grid-cols-1');
    expect(nav!.className).toContain('sm:grid-cols-2');
    expect(nav!.className).not.toContain('overflow-x-auto');
    expect(nav!.className).not.toContain('snap-x');

    expect(cards.length).toBe(2);
    for (const card of cards) {
      expect(card.className).not.toContain('w-[82vw]');
    }
  });

  it('keeps editorial variant unchanged regardless of destination count', async () => {
    const fixture = await setup(SAMPLE_DESTINATIONS, 'editorial');
    const host = fixture.nativeElement as HTMLElement;
    const nav = host.querySelector('nav');

    expect(nav).not.toBeNull();
    expect(nav!.className).toContain('divide-y');
    expect(nav!.className).not.toContain('overflow-x-auto');
    expect(nav!.className).not.toContain('snap-x');
  });
});
