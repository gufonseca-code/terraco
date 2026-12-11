import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { PageShellComponent } from '../components/layout/page-shell.component';
import {
  BreadcrumbComponent,
  type BreadcrumbItem,
} from '../components/shared/breadcrumb.component';
import { M3ButtonDirective } from '../components/shared/m3-tactile.directives';
import { ConsentService } from '../core/consent.service';
import { LEGAL_DOCUMENTS, type LegalDocumentKind } from '../core/legal.data';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';

export type { LegalDocumentKind } from '../core/legal.data';

@Component({
  selector: 'app-legal-page',
  imports: [BreadcrumbComponent, PageShellComponent, M3ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell mainClass="flex-1 bg-canvas">
      <section class="py-12 sm:py-16 lg:py-20">
        <div class="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
          <app-breadcrumb [items]="breadcrumbs()" navClass="mb-6" />

          <header class="space-y-3 border-b border-border-subtle pb-8">
            <p class="type-ui-meta type-numeric text-ink-muted">
              {{ content().updatedAt }}
            </p>
            <h1 class="type-display-lg text-ink">
              {{ content().title }}
            </h1>
            <p class="type-body-md max-w-[60ch] text-ink-muted">
              {{ content().subtitle }}
            </p>
          </header>

          <div class="divide-y divide-border-subtle">
            @for (section of content().sections; track section.title) {
              <section class="space-y-3 py-7">
                <h2 class="type-heading-md text-ink">
                  {{ section.title }}
                </h2>
                @for (paragraph of section.paragraphs; track paragraph) {
                  <p class="type-body-md text-ink-muted">
                    {{ paragraph }}
                  </p>
                }
                @if (kind() === 'privacidade' && section.id === 'direitos') {
                  <div
                    role="region"
                    aria-label="Preferências de cookies"
                    class="mt-4 flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4"
                  >
                    <div class="space-y-0.5">
                      <p class="type-ui-label text-ink">Preferências de cookies</p>
                      <p class="type-ui-meta font-normal text-ink-muted">
                        Status atual:
                        <span class="font-medium text-ink" data-testid="consent-status-value">{{
                          consentStatusLabel()
                        }}</span>
                        · Gerencie medição e marketing a qualquer momento.
                      </p>
                    </div>
                    <div class="shrink-0">
                      <button
                        type="button"
                        appM3Button
                        variant="outline"
                        (click)="openCookiePreferences()"
                        class="type-ui-meta inline-flex min-h-[44px] w-full items-center justify-center bg-canvas px-4 py-2 sm:w-auto"
                      >
                        Alterar preferências de cookies
                      </button>
                    </div>
                  </div>
                }
              </section>
            }
          </div>

          <div
            class="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border-subtle bg-surface p-6"
          >
            <div class="space-y-1">
              <p class="type-ui-label text-ink">Dúvidas sobre seus dados ou condições?</p>
              <p class="type-ui-label font-normal text-ink-muted">
                Fale diretamente com nossa equipe pelo WhatsApp.
              </p>
            </div>
            <a
              [href]="whatsappHref()"
              target="_blank"
              rel="noopener noreferrer"
              appM3Button
              variant="primary"
              class="type-ui-label inline-flex min-h-[44px] items-center justify-center px-5 py-2.5"
            >
              Falar no WhatsApp
            </a>
          </div>
        </div>
      </section>
    </app-page-shell>
  `,
})
export class LegalPageComponent {
  private readonly seoService = inject(SeoService);
  private readonly utmService = inject(UtmService);
  private readonly consentService = inject(ConsentService);

  readonly kind = input<LegalDocumentKind>('privacidade');
  readonly content = computed(() => LEGAL_DOCUMENTS[this.kind()] ?? LEGAL_DOCUMENTS.privacidade);
  readonly consentStatusLabel = this.consentService.statusLabel;
  readonly breadcrumbs = computed<readonly BreadcrumbItem[]>(() => [
    { label: 'Início', route: '/' },
    { label: this.content().title },
  ]);
  readonly whatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(
      'Olá! Gostaria de falar sobre privacidade ou termos de uso do Terraço.',
    ),
  );

  constructor() {
    effect(() => {
      this.seoService.updateLegalMeta(this.kind());
    });
  }

  protected openCookiePreferences(): void {
    this.consentService.openBanner();
  }
}
