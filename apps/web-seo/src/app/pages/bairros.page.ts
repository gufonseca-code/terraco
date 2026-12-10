import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { BairroDecisionProfileCtaComponent } from '../components/bairros/bairro-decision-profile-cta.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import {
  BreadcrumbComponent,
  type BreadcrumbItem,
} from '../components/shared/breadcrumb.component';
import { EditorialLinkComponent } from '../components/shared/editorial-link.component';
import { M3ButtonDirective, M3ChipDirective } from '../components/shared/m3-tactile.directives';
import {
  type JourneyDestination,
  NextJourneyComponent,
} from '../components/shared/next-journey.component';
import { TerracoIconComponent } from '../components/shared/terraco-icon.component';
import { ViewTransitionDirective } from '../components/shared/view-transition.directive';
import { BairrosService } from '../core/bairros.service';
import { type BairroMedia } from '../core/bairros.types';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import {
  BAIRRO_FILTERS,
  type BairroFilterId,
  type BairroIndexRow,
  buildBairroIndexRows,
  computeBairroFilterCounts,
  filterBairroIndexRows,
  hasVisibleBairroCaption,
} from './bairros-index.helpers';

const BAIRROS_NEXT_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Catálogo completo em BH',
    description:
      'Compare plantas, metragens e valores de todos os lançamentos disponíveis na cidade.',
    actionLabel: 'Explorar lançamentos',
    route: '/lancamentos',
  },
  {
    title: 'Prime View no Estoril',
    description:
      '2 quartos com suíte, Garden e Coberturas Lineares a 2 minutos da Av. Barão Homem de Melo.',
    actionLabel: 'Conhecer lançamento',
    route: ['/lancamentos', 'prime-view'],
  },
];

@Component({
  selector: 'app-bairros-page',
  imports: [
    NgOptimizedImage,
    RouterLink,
    BairroDecisionProfileCtaComponent,
    BreadcrumbComponent,
    EditorialLinkComponent,
    M3ButtonDirective,
    M3ChipDirective,
    PageShellComponent,
    NextJourneyComponent,
    TerracoIconComponent,
    ViewTransitionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bairros.page.html',
})
export class BairrosPageComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly seoService = inject(SeoService);

  readonly bairros = this.bairrosService.bairros;
  readonly isLoadingLaunches = computed<boolean>(
    () => this.lancamentosService.isLoadingList?.() ?? false,
  );
  readonly isLoadingBairros = computed<boolean>(
    () => this.bairrosService.isLoadingList?.() ?? false,
  );
  readonly hasBairrosError = computed<boolean>(() => this.bairrosService.listError?.() ?? false);
  readonly boundaryAttempt = signal<number>(0);
  readonly breadcrumbs: readonly BreadcrumbItem[] = [
    { label: 'Início', route: '/' },
    { label: 'Bairros' },
  ];
  readonly filters = BAIRRO_FILTERS;
  readonly nextDestinations = BAIRROS_NEXT_DESTINATIONS;

  readonly selectedFilter = signal<BairroFilterId>('todos');

  readonly bairroRows = computed<readonly BairroIndexRow[]>(() =>
    buildBairroIndexRows(this.bairros(), this.lancamentosService.lancamentos()),
  );

  readonly filterCounts = computed<Record<BairroFilterId, number>>(() =>
    computeBairroFilterCounts(this.bairroRows()),
  );

  readonly filteredRows = computed<readonly BairroIndexRow[]>(() =>
    filterBairroIndexRows(this.bairroRows(), this.selectedFilter()),
  );

  constructor() {
    effect(() => {
      this.seoService.updateBairrosIndexMeta(this.bairros());
    });
  }

  hasVisibleCaption(media: BairroMedia): boolean {
    return hasVisibleBairroCaption(media);
  }

  setFilter(id: BairroFilterId): void {
    this.selectedFilter.set(id);
  }

  retryBairros(): void {
    this.boundaryAttempt.update((n) => n + 1);
    void this.bairrosService.retryList?.();
  }
}
