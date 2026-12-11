import { ChangeDetectionStrategy, Component } from '@angular/core';
import {
  LANCAMENTOS_BUYING_GUIDE_INTRO,
  LANCAMENTOS_BUYING_GUIDE_PILLARS,
  LANCAMENTOS_CATALOG_FAQS,
} from '../../core/lancamentos-guide.data';
import { FaqAccordionComponent, type FaqAccordionItem } from '../shared/faq-accordion.component';

@Component({
  selector: 'app-catalog-buying-guide',
  imports: [FaqAccordionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <section
      id="guia-compra-bh"
      aria-labelledby="catalogo-guia-heading"
      class="border-y border-border-subtle bg-surface py-12 sm:py-16 lg:py-20"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12 xl:gap-16">
          <div class="space-y-3 lg:col-span-4">
            <h2 id="catalogo-guia-heading" class="type-display-lg text-ink">
              Guia para escolher um lançamento em Belo Horizonte
            </h2>
            <p class="max-w-[38ch] type-body-md text-ink-muted">
              {{ buyingGuideIntro }}
            </p>
          </div>

          <div class="divide-y divide-border-subtle border-y border-border-subtle lg:col-span-8">
            @for (pillar of buyingGuidePillars; track pillar.index) {
              <div class="grid gap-2 py-6 sm:grid-cols-12 sm:items-baseline sm:gap-6 sm:py-7">
                <h3 class="type-heading-sm text-ink sm:col-span-4">
                  {{ pillar.title }}
                </h3>
                <p class="max-w-[58ch] type-body-md text-ink-muted sm:col-span-8">
                  {{ pillar.content }}
                </p>
              </div>
            }
          </div>
        </div>
      </div>
    </section>

    <section
      id="catalogo-faq"
      aria-labelledby="catalogo-faq-heading"
      class="bg-canvas py-12 sm:py-16 lg:py-20"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-3xl">
          <h2 id="catalogo-faq-heading" class="type-display-lg text-ink">
            Perguntas frequentes sobre lançamentos em BH
          </h2>

          <app-faq-accordion
            class="mt-6 sm:mt-8"
            [items]="catalogFaqItems"
            idPrefix="catalogo-lancamentos-faq"
          />
        </div>
      </div>
    </section>
  `,
})
export class CatalogBuyingGuideComponent {
  readonly buyingGuideIntro = LANCAMENTOS_BUYING_GUIDE_INTRO;
  readonly buyingGuidePillars = LANCAMENTOS_BUYING_GUIDE_PILLARS;
  readonly catalogFaqItems: readonly FaqAccordionItem[] = LANCAMENTOS_CATALOG_FAQS.map((faq) => ({
    question: faq.pergunta,
    answer: faq.resposta,
  }));
}
