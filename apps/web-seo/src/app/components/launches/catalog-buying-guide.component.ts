import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  signal,
  viewChildren,
} from '@angular/core';
import {
  LANCAMENTOS_BUYING_GUIDE_INTRO,
  LANCAMENTOS_BUYING_GUIDE_PILLARS,
  LANCAMENTOS_CATALOG_FAQS,
} from '../../core/lancamentos-guide.data';

@Component({
  selector: 'app-catalog-buying-guide',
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
            <h2
              id="catalogo-guia-heading"
              class="font-display text-[clamp(1.625rem,2.8vw,2.125rem)] font-medium not-italic leading-[1.12] tracking-[-0.025em] text-ink"
            >
              Guia para escolher um lançamento em Belo Horizonte
            </h2>
            <p class="max-w-[38ch] text-[15px] font-normal leading-[1.55] text-ink-muted">
              {{ buyingGuideIntro }}
            </p>
          </div>

          <div class="divide-y divide-border-subtle border-y border-border-subtle lg:col-span-8">
            @for (pillar of buyingGuidePillars; track pillar.index) {
              <div class="grid gap-2 py-6 sm:grid-cols-12 sm:items-baseline sm:gap-6 sm:py-7">
                <h3
                  class="font-display text-[1.125rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink sm:col-span-4"
                >
                  {{ pillar.title }}
                </h3>
                <p
                  class="max-w-[58ch] text-[15px] font-normal leading-[1.6] text-ink-muted sm:col-span-8"
                >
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
          <h2
            id="catalogo-faq-heading"
            class="font-display text-[clamp(1.5rem,2.8vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.025em] text-ink"
          >
            Perguntas frequentes sobre lançamentos em BH
          </h2>

          <div class="terraco-m3-accordion-group mt-6 sm:mt-8">
            @for (faq of catalogFaqs; track faq.pergunta; let i = $index) {
              @let isOpen = expandedFaqIndex() === i;
              <div class="terraco-m3-accordion-item" [attr.data-expanded]="isOpen">
                <h3 class="font-sans">
                  <button
                    #faqTrigger
                    type="button"
                    [id]="'catalogo-lancamentos-faq-trigger-' + i"
                    [attr.aria-expanded]="isOpen"
                    [attr.aria-controls]="'catalogo-lancamentos-faq-panel-' + i"
                    (click)="toggleFaq(i)"
                    (keydown)="onFaqKeydown($event, i, catalogFaqs.length)"
                    class="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-medium leading-[1.45] text-ink transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-offset-[-2px]"
                  >
                    <span>{{ faq.pergunta }}</span>
                    <span aria-hidden="true" class="terraco-m3-accordion-icon">
                      <svg
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.85"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        class="terraco-m3-accordion-chevron h-4 w-4"
                      >
                        <path d="m5.5 7.5 4.5 4.5 4.5-4.5" />
                      </svg>
                    </span>
                  </button>
                </h3>

                <div
                  role="region"
                  [id]="'catalogo-lancamentos-faq-panel-' + i"
                  [attr.aria-labelledby]="'catalogo-lancamentos-faq-trigger-' + i"
                  [attr.inert]="isOpen ? null : true"
                  class="terraco-m3-accordion-panel"
                >
                  <div class="terraco-m3-accordion-body">
                    <div class="px-5 pb-5">
                      <p
                        class="border-t border-border-subtle/70 pt-3.5 text-[14px] font-normal leading-[1.65] text-ink-muted sm:text-[15px]"
                      >
                        {{ faq.resposta }}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    </section>
  `,
})
export class CatalogBuyingGuideComponent {
  readonly buyingGuideIntro = LANCAMENTOS_BUYING_GUIDE_INTRO;
  readonly buyingGuidePillars = LANCAMENTOS_BUYING_GUIDE_PILLARS;
  readonly catalogFaqs = LANCAMENTOS_CATALOG_FAQS;
  readonly expandedFaqIndex = signal<number | null>(null);

  private readonly faqTriggers = viewChildren<ElementRef<HTMLButtonElement>>('faqTrigger');

  toggleFaq(index: number): void {
    this.expandedFaqIndex.update((current) => (current === index ? null : index));
  }

  onFaqKeydown(event: KeyboardEvent, index: number, total: number): void {
    if (total <= 1) return;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowDown') {
      nextIndex = (index + 1) % total;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (index - 1 + total) % total;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = total - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      this.faqTriggers()[nextIndex]?.nativeElement.focus();
    }
  }
}
