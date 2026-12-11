import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { LaunchExplorerComponent } from '../components/launches/launch-explorer.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { normalizeCatalogViewMode } from '../core/catalog-query.contract';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-lancamentos-page',
  imports: [PageShellComponent, LaunchExplorerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell mainClass="flex min-h-dvh flex-1 flex-col">
      <app-launch-explorer />
    </app-page-shell>
  `,
})
export class LancamentosPageComponent {
  private readonly seoService = inject(SeoService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly queryParamMap = this.route?.queryParamMap
    ? toSignal(this.route.queryParamMap, {
        initialValue: this.route.snapshot?.queryParamMap ?? convertToParamMap({}),
      })
    : null;
  private readonly isMapView = computed(
    () => normalizeCatalogViewMode(this.queryParamMap?.().get('visao')) === 'mapa',
  );

  constructor() {
    effect(() => {
      this.seoService.updateLancamentosMeta(this.lancamentosService.filteredLancamentos(), {
        isFiltered: this.lancamentosService.hasActiveFilters() || this.isMapView(),
      });
    });
  }
}
