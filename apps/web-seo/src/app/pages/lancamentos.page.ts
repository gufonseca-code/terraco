import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LaunchExplorerComponent } from '../components/launches/launch-explorer.component';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { normalizeCatalogViewMode } from '../core/catalog-query.contract';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-lancamentos-page',
  imports: [NavbarComponent, LaunchExplorerComponent, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <app-navbar />
      <main id="homepage" tabindex="-1" class="flex min-h-dvh flex-1 flex-col">
        <app-launch-explorer />
      </main>
      <app-footer />
    </div>
  `,
})
export class LancamentosPageComponent {
  private readonly seoService = inject(SeoService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly queryParamMap = this.route
    ? toSignal(this.route.queryParamMap, {
        initialValue: this.route.snapshot?.queryParamMap,
      })
    : undefined;
  private readonly isMapView = computed(
    () => normalizeCatalogViewMode(this.queryParamMap?.()?.get('visao')) === 'mapa',
  );
  private readonly hasActiveFilters = computed(
    () =>
      this.lancamentosService.searchQuery().trim().length > 0 ||
      this.lancamentosService.activeFilter().trim() !== 'Todos' ||
      this.lancamentosService.tipologiaFilter().trim() !== 'Todas' ||
      Boolean(this.lancamentosService.objetivoFilter()),
  );

  constructor() {
    effect(() => {
      this.seoService.updateLancamentosMeta(this.lancamentosService.filteredLancamentos(), {
        isFiltered: this.hasActiveFilters() || this.isMapView(),
      });
    });
  }
}
