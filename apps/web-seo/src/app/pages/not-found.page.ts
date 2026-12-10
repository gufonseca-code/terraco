import { isPlatformServer } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  RESPONSE_INIT,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { EditorialLinkComponent } from '../components/shared/editorial-link.component';
import { M3ButtonDirective } from '../components/shared/m3-tactile.directives';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-not-found-content',
  imports: [RouterLink, EditorialLinkComponent, M3ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-1 flex-col',
  },
  template: `
    <div class="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div class="terraco-reveal max-w-md space-y-4">
        <h1 class="type-display-lg text-ink">404</h1>
        <p class="type-body-md text-ink-muted">Esta página não foi encontrada.</p>
        <div class="pt-4">
          <a
            routerLink="/lancamentos"
            appM3Button
            variant="primary"
            class="type-ui-label inline-flex min-h-[44px] items-center justify-center px-6 py-3"
          >
            Ver lançamentos
          </a>
        </div>
        <nav
          aria-label="Outros caminhos úteis"
          class="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-2"
        >
          <app-editorial-link label="Voltar para o início" routerLink="/" tone="ink" size="md" />
          <app-editorial-link
            label="Guias de bairros em BH"
            routerLink="/bairros"
            tone="muted"
            size="md"
            weight="normal"
          />
        </nav>
      </div>
    </div>
  `,
})
export class NotFoundContentComponent {}

@Component({
  selector: 'app-not-found-page',
  imports: [PageShellComponent, NotFoundContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell [suppressActiveNav]="true">
      <app-not-found-content />
    </app-page-shell>
  `,
})
export class NotFoundPageComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });
  private readonly seoService = inject(SeoService);

  constructor() {
    if (isPlatformServer(this.platformId) && this.responseInit) {
      this.responseInit.status = 404;
      this.responseInit.statusText = 'Not Found';
    }
    this.seoService.updateNotFoundMeta();
  }
}
