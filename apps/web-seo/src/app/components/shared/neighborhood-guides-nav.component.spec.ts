import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type NeighborhoodGuideLink,
  NeighborhoodGuidesNavComponent,
} from './neighborhood-guides-nav.component';

const MOCK_GUIDES: readonly NeighborhoodGuideLink[] = [
  { label: 'Estoril', route: '/bairros/estoril' },
  { label: 'Santa Efigênia', route: '/bairros/santa-efigenia' },
  { label: 'Buritis', route: '/bairros/buritis' },
];

describe('NeighborhoodGuidesNavComponent', () => {
  let fixture: ComponentFixture<NeighborhoodGuidesNavComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NeighborhoodGuidesNavComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(NeighborhoodGuidesNavComponent);
    fixture.componentRef.setInput('ariaLabel', 'Guias de bairros na descoberta');
    fixture.componentRef.setInput('guides', MOCK_GUIDES);
  });

  it('renders a nav landmark with the provided unique aria-label and links', async () => {
    await fixture.whenStable();
    const nav = fixture.nativeElement.querySelector('nav') as HTMLElement | null;
    expect(nav).not.toBeNull();
    expect(nav?.getAttribute('aria-label')).toBe('Guias de bairros na descoberta');

    const links = Array.from(
      fixture.nativeElement.querySelectorAll('nav a'),
    ) as HTMLAnchorElement[];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Estoril',
      'Santa Efigênia',
      'Buritis',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/bairros/estoril',
      '/bairros/santa-efigenia',
      '/bairros/buritis',
    ]);
  });

  it('supports custom heading and footer variant styling', async () => {
    fixture.componentRef.setInput('ariaLabel', 'Guias de bairros no rodapé');
    fixture.componentRef.setInput('heading', 'Bairros em BH');
    fixture.componentRef.setInput('variant', 'footer');
    await fixture.whenStable();

    const nav = fixture.nativeElement.querySelector('nav') as HTMLElement | null;
    const heading = fixture.nativeElement.querySelector('nav > span') as HTMLElement | null;
    expect(nav?.getAttribute('aria-label')).toBe('Guias de bairros no rodapé');
    expect(heading?.textContent?.trim()).toBe('Bairros em BH');
    expect(heading?.className).toContain('text-ink/75');
  });
});
