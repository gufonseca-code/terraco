import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LaunchExplorerComponent } from '../components/launches/launch-explorer.component';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-lancamentos-page',
  imports: [NavbarComponent, LaunchExplorerComponent, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <app-navbar />
      <main id="main-content" tabindex="-1" class="flex min-h-dvh flex-1 flex-col scroll-mt-[58px]">
        <app-launch-explorer />
      </main>
      <app-footer />
    </div>
  `,
})
export class LancamentosPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly seoService = inject(SeoService);
  private readonly lancamentosService = inject(LancamentosService);

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  private readonly hasActiveFilterParams = computed(() => {
    const params = this.queryParamMap();
    const q = (params.get('q') ?? '').trim();
    const bairro = (params.get('bairro') ?? '').trim().toLowerCase();
    const tipologia = (params.get('tipologia') ?? '').trim().toLowerCase();
    const faixa = (params.get('faixa') ?? '').trim().toLowerCase();
    const objetivo = (params.get('objetivo') ?? '').trim();
    const ordem = (params.get('ordem') ?? '').trim().toLowerCase();

    return Boolean(
      q ||
      (bairro && bairro !== 'todos') ||
      (tipologia && tipologia !== 'todas') ||
      (faixa && faixa !== 'all') ||
      objetivo ||
      (ordem && ordem !== 'relevancia'),
    );
  });

  constructor() {
    effect(() => {
      this.seoService.updateLancamentosMeta(this.lancamentosService.lancamentos(), {
        isFiltered: this.hasActiveFilterParams(),
      });
    });
  }
}
