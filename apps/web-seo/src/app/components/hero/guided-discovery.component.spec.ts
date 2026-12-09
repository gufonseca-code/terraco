import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { GuidedDiscoveryComponent } from './guided-discovery.component';

describe('GuidedDiscoveryComponent', () => {
  let fixture: ComponentFixture<GuidedDiscoveryComponent>;
  let component: GuidedDiscoveryComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GuidedDiscoveryComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: { lancamentos: signal(LANCAMENTOS).asReadonly() },
        },
      ],
    });
    fixture = TestBed.createComponent(GuidedDiscoveryComponent);
    component = fixture.componentInstance;
  });

  it('renders distinct accessible names on inline match editorial links', async () => {
    component.toggleObjetivo('Dar um upgrade');
    await fixture.whenStable();

    const matches = component.inlineMatches();
    expect(matches.length).toBeGreaterThan(0);

    const links = Array.from(
      fixture.nativeElement.querySelectorAll('app-editorial-link a'),
    ) as HTMLAnchorElement[];
    expect(links.length).toBe(matches.length);

    links.forEach((link, idx) => {
      const item = matches[idx].item;
      expect(link.getAttribute('href')).toBe(`/lancamentos/${item.slug}`);
      expect(link.textContent?.trim()).toBe(`Conhecer lançamento ${item.nome}`);
      expect(link.querySelector('span:not(.sr-only)')?.textContent).toBe('Conhecer lançamento');
      expect(link.querySelector('span.sr-only')?.textContent).toBe(` ${item.nome}`);
      expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });
  });

  it('renders all 3 filter rows as connected M3 button groups', async () => {
    await fixture.whenStable();
    const groups = Array.from(
      fixture.nativeElement.querySelectorAll('.terraco-m3-group'),
    ) as HTMLElement[];
    expect(groups).toHaveLength(3);
    groups.forEach((group) => {
      const items = group.querySelectorAll('.terraco-m3-group-item');
      expect(items.length).toBeGreaterThanOrEqual(3);
    });
  });
});
