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
import { BAIRRO_CARD_IMAGE_SIZES, terracoImageSrcset } from '../app.config';
import { BairroDecisionProfileCtaComponent } from '../components/bairros/bairro-decision-profile-cta.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import {
  BreadcrumbComponent,
  type BreadcrumbItem,
} from '../components/shared/breadcrumb.component';
import { EditorialLinkComponent } from '../components/shared/editorial-link.component';
import { InlineErrorRecoveryComponent } from '../components/shared/inline-error-recovery.component';
import { M3ButtonDirective, M3ChipDirective } from '../components/shared/m3-tactile.directives';
import { ViewTransitionDirective } from '../components/shared/view-transition.directive';
import { BairrosService } from '../core/bairros.service';
import { type BairroMedia } from '../core/bairros.types';
import { LancamentosService } from '../core/lancamentos.service';
import { MobileRailImageGateDirective } from '../core/mobile-rail-image-gate.directive';
import { SeoService } from '../core/seo.service';
import {
  BAIRRO_FILTERS,
  type BairroFilterId,
  type BairroIndexRow,
  buildBairroIndexRows,
  computeBairroFilterCounts,
  filterBairroIndexRows,
  hasVisibleBairroCaption,
  resolveBairroMediaAlt,
} from './bairros-index.helpers';

@Component({
  selector: 'app-bairros-page',
  imports: [
    NgOptimizedImage,
    RouterLink,
    BairroDecisionProfileCtaComponent,
    BreadcrumbComponent,
    EditorialLinkComponent,
    InlineErrorRecoveryComponent,
    M3ButtonDirective,
    M3ChipDirective,
    MobileRailImageGateDirective,
    PageShellComponent,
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
  readonly hasLaunchesError = computed<boolean>(
    () => this.lancamentosService.listError?.() ?? false,
  );
  readonly boundaryAttempt = signal<number>(0);
  readonly breadcrumbs: readonly BreadcrumbItem[] = [
    { label: 'Início', route: '/' },
    { label: 'Bairros' },
  ];
  readonly filters = BAIRRO_FILTERS;
  readonly cardImageSizes = BAIRRO_CARD_IMAGE_SIZES;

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

  resolveMediaAlt(media: BairroMedia, bairroNome: string): string {
    return resolveBairroMediaAlt(media, bairroNome);
  }

  resolveImageSrcset(url: string): string | undefined {
    return terracoImageSrcset(url);
  }

  setFilter(id: BairroFilterId): void {
    this.selectedFilter.set(id);
  }

  retryBairros(): void {
    this.boundaryAttempt.update((n) => n + 1);
    void this.bairrosService.retryList?.();
  }

  retryLaunches(): void {
    void this.lancamentosService.retryList?.();
  }
}
