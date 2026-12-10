import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { LaunchFaqItem } from '../../core/lancamentos.helpers';
import { FaqAccordionComponent, type FaqAccordionItem } from '../shared/faq-accordion.component';

@Component({
  selector: 'app-launch-journey',
  imports: [FaqAccordionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    @if (accordionItems().length > 0) {
      <section
        id="perguntas-frequentes"
        aria-labelledby="launch-faq-heading"
        class="border-t border-border-subtle bg-canvas py-12 sm:py-16 lg:py-20"
      >
        <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="max-w-3xl">
            <h2 id="launch-faq-heading" class="type-display-lg text-ink">Perguntas frequentes</h2>
            @if (subtitle()) {
              <p class="mt-2 type-body-md text-ink-muted">
                {{ subtitle() }}
              </p>
            }

            <app-faq-accordion
              class="mt-6 sm:mt-8"
              [items]="accordionItems()"
              [idPrefix]="faqIdPrefix()"
              [resetKey]="slug()"
              [defaultExpandedIndex]="0"
            />
          </div>
        </div>
      </section>
    }
  `,
})
export class LaunchJourneyComponent {
  readonly slug = input.required<string>();
  readonly faqs = input<readonly LaunchFaqItem[]>([]);
  readonly launchName = input<string>('');
  readonly bairro = input<string>('');

  protected readonly faqIdPrefix = computed(() => `launch-faq-${this.slug() || 'item'}`);

  protected readonly subtitle = computed(() => {
    const name = this.launchName().trim();
    const neighborhood = this.bairro().trim();
    if (name && neighborhood) {
      return `Detalhes essenciais · ${name} (${neighborhood})`;
    }
    if (name) {
      return `Detalhes essenciais · ${name}`;
    }
    return '';
  });

  protected readonly accordionItems = computed<readonly FaqAccordionItem[]>(() =>
    this.faqs().map((faq) => ({
      question: faq.pergunta,
      answer: faq.resposta,
    })),
  );
}
