import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { CatalogBuyingGuideComponent } from '../components/launches/catalog-buying-guide.component';
import { LaunchExplorerComponent } from '../components/launches/launch-explorer.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-lancamentos-page',
  imports: [PageShellComponent, LaunchExplorerComponent, CatalogBuyingGuideComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell mainClass="flex min-h-dvh flex-1 flex-col">
      <app-launch-explorer />
      <app-catalog-buying-guide />
    </app-page-shell>
  `,
})
export class LancamentosPageComponent {
  private readonly seoService = inject(SeoService);
  private readonly lancamentosService = inject(LancamentosService);

  constructor() {
    effect(() => {
      this.seoService.updateLancamentosMeta(this.lancamentosService.filteredLancamentos(), {
        isFiltered: this.lancamentosService.hasActiveFilters(),
      });
    });
  }
}
