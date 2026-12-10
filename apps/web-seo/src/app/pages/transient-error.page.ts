import { isPlatformServer } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  RESPONSE_INIT,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { EditorialLinkComponent } from '../components/shared/editorial-link.component';
import { M3ButtonDirective } from '../components/shared/m3-tactile.directives';
import { TerracoIconComponent } from '../components/shared/terraco-icon.component';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-transient-error-content',
  imports: [RouterLink, EditorialLinkComponent, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-1 flex-col',
  },
  template: `
    <section
      aria-labelledby="transient-error-heading"
      class="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center sm:py-20"
    >
      <div class="terraco-reveal mx-auto max-w-2xl space-y-5">
        <p class="type-ui-meta uppercase tracking-widest text-ink-muted">
          Instabilidade temporária
        </p>
        <h1 id="transient-error-heading" class="type-display-lg text-ink">
          Não foi possível carregar esta página agora
        </h1>
        <p class="mx-auto max-w-xl type-body-md text-ink-muted">
          Nossos dados estão temporariamente indisponíveis. Tente novamente em instantes ou veja os
          lançamentos em Belo Horizonte.
        </p>
        <div class="flex flex-col items-center justify-center gap-3.5 pt-4 sm:flex-row">
          <button
            type="button"
            appM3Button
            variant="primary"
            [disabled]="retrying()"
            [attr.aria-busy]="retrying() ? 'true' : null"
            (click)="retry.emit()"
            class="type-ui-label inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 px-7 py-3 disabled:cursor-wait disabled:opacity-70 sm:w-auto"
          >
            <app-icon name="refresh" svgClass="h-4 w-4 shrink-0" />
            <span>{{ retrying() ? 'Tentando novamente…' : 'Tentar novamente' }}</span>
          </button>
          <a
            routerLink="/lancamentos"
            appM3Button
            variant="tonal"
            class="type-ui-label inline-flex min-h-[44px] w-full items-center justify-center px-7 py-3 sm:w-auto"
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
    </section>
  `,
})
export class TransientErrorContentComponent {
  readonly retrying = input<boolean>(false);
  readonly retry = output<void>();
}

@Component({
  selector: 'app-transient-error-page',
  imports: [PageShellComponent, TransientErrorContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell [suppressActiveNav]="true">
      <app-transient-error-content [retrying]="retrying()" (retry)="retry.emit()" />
    </app-page-shell>
  `,
})
export class TransientErrorPageComponent {
  readonly retrying = input<boolean>(false);
  readonly retry = output<void>();

  private readonly platformId = inject(PLATFORM_ID);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });
  private readonly seoService = inject(SeoService);

  constructor() {
    if (isPlatformServer(this.platformId) && this.responseInit) {
      this.responseInit.status = 503;
      this.responseInit.statusText = 'Service Unavailable';
    }
    this.seoService.updateTransientErrorMeta?.();
  }
}
