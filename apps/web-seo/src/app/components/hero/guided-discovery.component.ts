import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LancamentosService } from '../../core/lancamentos.service';
import { LiveAnnouncerService } from '../../core/live-announcer.service';
import {
  M3ButtonDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import {
  type NeighborhoodGuideLink,
  NeighborhoodGuidesNavComponent,
} from '../shared/neighborhood-guides-nav.component';
import { SectionHandoffComponent } from '../shared/section-handoff.component';
import { GuidedDiscoveryResultsComponent } from './guided-discovery-results.component';
import {
  type GuidedMatchPreview,
  OBJETIVO_OPTIONS,
  type ObjetivoOption,
  REGIAO_OPTIONS,
  type RegiaoOption,
  TIPOLOGIA_OPTIONS,
  type TipologiaOption,
  buildGuidedCtaLabel,
  buildGuidedMatchPreviews,
  buildGuidedQueryParams,
  buildGuidedSummary,
  filterAndRankGuidedLaunches,
} from './guided-discovery.helpers';

const NEIGHBORHOOD_GUIDES: readonly NeighborhoodGuideLink[] = [
  { label: 'Estoril', route: '/bairros/estoril' },
  { label: 'Santa Efigênia', route: '/bairros/santa-efigenia' },
  { label: 'Serrano', route: '/bairros/serrano' },
  { label: 'Buritis', route: '/bairros/buritis' },
];

@Component({
  selector: 'app-guided-discovery',
  imports: [
    RouterLink,
    GuidedDiscoveryResultsComponent,
    M3ButtonDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    NeighborhoodGuidesNavComponent,
    SectionHandoffComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './guided-discovery.component.html',
})
export class GuidedDiscoveryComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly objetivoOptions = OBJETIVO_OPTIONS;
  readonly tipologiaOptions = TIPOLOGIA_OPTIONS;
  readonly regiaoOptions = REGIAO_OPTIONS;
  readonly neighborhoodGuides = NEIGHBORHOOD_GUIDES;

  readonly objetivo = signal<ObjetivoOption | null>(null);
  readonly tipologia = signal<TipologiaOption | null>(null);
  readonly regiao = signal<RegiaoOption | null>(null);

  readonly hasSelection = computed(
    () => this.objetivo() !== null || this.tipologia() !== null || this.regiao() !== null,
  );

  readonly matchedLancamentos = computed(() =>
    filterAndRankGuidedLaunches(this.lancamentosService.lancamentos(), {
      objetivo: this.objetivo(),
      tipologia: this.tipologia(),
      regiao: this.regiao(),
    }),
  );

  readonly inlineMatches = computed<readonly GuidedMatchPreview[]>(() => {
    if (!this.hasSelection()) {
      return [];
    }
    return buildGuidedMatchPreviews(this.matchedLancamentos(), this.objetivo());
  });

  readonly matchedSummary = computed(() => buildGuidedSummary(this.matchedLancamentos()));

  readonly ctaLabel = computed(() =>
    buildGuidedCtaLabel(this.hasSelection(), this.matchedLancamentos().length),
  );

  readonly ctaQueryParams = computed<Record<string, string>>(() =>
    buildGuidedQueryParams(this.hasSelection(), this.matchedLancamentos().length, {
      objetivo: this.objetivo(),
      tipologia: this.tipologia(),
      regiao: this.regiao(),
    }),
  );

  toggleObjetivo(option: ObjetivoOption): void {
    this.objetivo.update((current) => (current === option ? null : option));
    this.announceSelectionState();
  }

  toggleTipologia(option: TipologiaOption): void {
    this.tipologia.update((current) => (current === option ? null : option));
    this.announceSelectionState();
  }

  toggleRegiao(option: RegiaoOption): void {
    this.regiao.update((current) => (current === option ? null : option));
    this.announceSelectionState();
  }

  clearSelections(): void {
    this.objetivo.set(null);
    this.tipologia.set(null);
    this.regiao.set(null);
    this.announceSelectionState();
  }

  private announceSelectionState(): void {
    if (!this.hasSelection()) {
      this.liveAnnouncer.announce(
        'Filtros limpos. Escolha uma ou mais opções para ver quais lançamentos combinam com o seu momento.',
      );
      return;
    }

    if (this.matchedLancamentos().length > 0) {
      this.liveAnnouncer.announce(this.matchedSummary());
      return;
    }

    this.liveAnnouncer.announce(
      'Nenhum lançamento exato com essa combinação. Explore o catálogo completo em BH.',
    );
  }
}
