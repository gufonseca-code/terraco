import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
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
  private readonly seoService = inject(SeoService);
  private readonly lancamentosService = inject(LancamentosService);

  constructor() {
    effect(() => {
      this.seoService.updateLancamentosMeta(this.lancamentosService.lancamentos());
    });
  }
}
