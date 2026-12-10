import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { LiveAnnouncerService } from '../../core/live-announcer.service';
import { GuidedDiscoveryComponent } from './guided-discovery.component';

describe('GuidedDiscoveryComponent', () => {
  let fixture: ComponentFixture<GuidedDiscoveryComponent>;
  let component: GuidedDiscoveryComponent;
  let liveAnnouncer: LiveAnnouncerService;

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
    liveAnnouncer = TestBed.inject(LiveAnnouncerService);
  });

  it('does not mount aria-live on the conditional matches grid and announces match counts', async () => {
    await fixture.whenStable();
    expect(liveAnnouncer.message()).toBe('');

    component.toggleObjetivo('Investir');
    await fixture.whenStable();

    expect(component.matchedLancamentos().length).toBeGreaterThan(0);
    expect(liveAnnouncer.message()).toBe(component.matchedSummary());

    const grid = fixture.nativeElement.querySelector(
      '[data-testid="guided-discovery-matches"]',
    ) as HTMLElement | null;
    expect(grid).not.toBeNull();
    expect(grid?.getAttribute('aria-live')).toBeNull();
  });

  it('announces the zero-match message when no launches match the selected filters', async () => {
    const emptyTestBed = TestBed.resetTestingModule();
    emptyTestBed.configureTestingModule({
      imports: [GuidedDiscoveryComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: { lancamentos: signal([]).asReadonly() },
        },
      ],
    });
    const emptyFixture = emptyTestBed.createComponent(GuidedDiscoveryComponent);
    const emptyComponent = emptyFixture.componentInstance;
    const emptyAnnouncer = emptyTestBed.inject(LiveAnnouncerService);
    await emptyFixture.whenStable();

    emptyComponent.toggleTipologia('Garden ou cobertura');
    await emptyFixture.whenStable();

    expect(emptyAnnouncer.message()).toBe(
      'Nenhum lançamento exato com essa combinação. Explore o catálogo completo em BH.',
    );
  });

  it('announces the cleared-filter prompt when clearing selections', async () => {
    await fixture.whenStable();

    component.toggleObjetivo('Sair do aluguel');
    component.clearSelections();

    expect(liveAnnouncer.message()).toBe(
      'Filtros limpos. Escolha uma ou mais opções para ver quais lançamentos combinam com o seu momento.',
    );
  });

  it('renders distinct accessible names on inline match editorial links', async () => {
    component.toggleObjetivo('Dar um upgrade');
    await fixture.whenStable();

    const matches = component.inlineMatches();
    expect(matches.length).toBeGreaterThan(0);

    const links = Array.from(
      fixture.nativeElement.querySelectorAll('article app-editorial-link a'),
    ) as HTMLAnchorElement[];
    expect(links.length).toBe(matches.length);

    links.forEach((link, idx) => {
      const match = matches[idx];
      expect(match).toBeDefined();
      if (!match) return;
      const item = match.item;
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
