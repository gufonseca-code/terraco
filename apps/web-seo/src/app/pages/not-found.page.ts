import { isPlatformServer } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  RESPONSE_INIT,
  inject,
} from '@angular/core';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { PageErrorFallbackComponent } from '../components/shared/page-error-fallback.component';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-not-found-page',
  imports: [NavbarComponent, PageErrorFallbackComponent, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <app-navbar />
      <main id="main-content" tabindex="-1" class="flex flex-1 flex-col scroll-mt-[58px]">
        <app-page-error-fallback />
      </main>
      <app-footer />
    </div>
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
