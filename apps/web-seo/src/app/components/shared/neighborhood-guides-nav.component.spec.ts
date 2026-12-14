import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type NeighborhoodGuideNavItem,
  NeighborhoodGuidesNavComponent,
} from './neighborhood-guides-nav.component';

const SAMPLE_GUIDES: readonly NeighborhoodGuideNavItem[] = [
  { label: 'Estoril', route: '/bairros/estoril' },
  { label: 'Prado', route: '/bairros/prado' },
];

describe('NeighborhoodGuidesNavComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NeighborhoodGuidesNavComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
  });

  it('renders a <nav> with the required contextual aria-label and guide links', async () => {
    const fixture = TestBed.createComponent(NeighborhoodGuidesNavComponent);
    fixture.componentRef.setInput('ariaLabel', 'Guias de bairros no rodapé');
    fixture.componentRef.setInput('heading', 'Bairros em BH');
    fixture.componentRef.setInput('variant', 'footer');
    fixture.componentRef.setInput('guides', SAMPLE_GUIDES);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const nav = host.querySelector('nav');
    expect(nav).not.toBeNull();
    expect(nav?.getAttribute('aria-label')).toBe('Guias de bairros no rodapé');
    expect(nav?.querySelector('span')?.textContent?.trim()).toBe('Bairros em BH');

    const links = Array.from(nav?.querySelectorAll('a') ?? []).map((a) => ({
      label: a.textContent?.trim(),
      href: a.getAttribute('href'),
    }));
    expect(links).toEqual([
      { label: 'Estoril', href: '/bairros/estoril' },
      { label: 'Prado', href: '/bairros/prado' },
    ]);
  });

  it('omits the <nav> element when guides list is empty', async () => {
    const fixture = TestBed.createComponent(NeighborhoodGuidesNavComponent);
    fixture.componentRef.setInput('ariaLabel', 'Guias de bairros no catálogo');
    fixture.componentRef.setInput('guides', []);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('nav')).toBeNull();
  });
});
