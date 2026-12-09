import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BAIRROS_BH } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { BairrosPageComponent } from './bairros.page';

describe('BairrosPageComponent', () => {
  let fixture: ComponentFixture<BairrosPageComponent>;
  let component: BairrosPageComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [BairrosPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: { lancamentos: signal(LANCAMENTOS).asReadonly() },
        },
        {
          provide: BairrosService,
          useValue: { bairros: signal(BAIRROS_BH).asReadonly() },
        },
      ],
    });
    fixture = TestBed.createComponent(BairrosPageComponent);
    component = fixture.componentInstance;
  });

  it('renders neighborhood-specific accessible names and preserves queryParams on footer editorial links', async () => {
    await fixture.whenStable();

    const rows = component.filteredRows();
    expect(rows.length).toBeGreaterThan(0);

    const articles = Array.from(fixture.nativeElement.querySelectorAll('article')) as HTMLElement[];
    expect(articles.length).toBe(rows.length);

    rows.forEach((row, idx) => {
      const links = Array.from(
        articles[idx].querySelectorAll('app-editorial-link a'),
      ) as HTMLAnchorElement[];

      const guideLink = links[0];
      expect(guideLink).toBeDefined();
      expect(guideLink.getAttribute('href')).toBe(`/bairros/${row.bairro.slug}`);
      expect(guideLink.textContent?.trim()).toBe(`Ler guia do bairro ${row.bairro.nome}`);
      expect(guideLink.querySelector('span:not(.sr-only)')?.textContent).toBe('Ler guia do bairro');
      expect(guideLink.querySelector('span.sr-only')?.textContent).toBe(` ${row.bairro.nome}`);
      expect(guideLink.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

      if (row.launchCount > 0) {
        const launchesLink = links[1];
        const expectedSuffix = row.isNearbyOnly
          ? `próximos de ${row.bairro.nome}`
          : `em ${row.bairro.nome}`;

        expect(launchesLink).toBeDefined();
        expect(launchesLink.getAttribute('href')).toBe(
          `/lancamentos?q=${encodeURIComponent(row.searchQuery).replace(/%20/g, '%20')}`,
        );
        expect(launchesLink.textContent?.trim()).toBe(`Ver lançamentos ${expectedSuffix}`);
        expect(launchesLink.querySelector('span:not(.sr-only)')?.textContent).toBe(
          'Ver lançamentos',
        );
        expect(launchesLink.querySelector('span.sr-only')?.textContent).toBe(` ${expectedSuffix}`);
        expect(launchesLink.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      } else {
        expect(links.length).toBe(1);
      }
    });
  });
});
