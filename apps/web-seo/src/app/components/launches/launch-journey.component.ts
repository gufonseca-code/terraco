import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LAUNCH_JOURNEY_FAQS } from '../../core/launch-journey.data';
import { FaqAccordionComponent } from '../shared/faq-accordion.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

export interface LaunchJourneyStep {
  readonly number: string;
  readonly title: string;
  readonly description: string;
  readonly isWhatsApp?: boolean;
}

export const LAUNCH_JOURNEY_STEPS: readonly LaunchJourneyStep[] = [
  {
    number: '01',
    title: 'Chame no WhatsApp',
    description: 'Conte o que você procura. Sem formulário, sem ligação e sem cadastro.',
    isWhatsApp: true,
  },
  {
    number: '02',
    title: 'Receba a tabela e tire as dúvidas',
    description:
      'Você fala direto com o corretor, recebe a tabela atualizada e as condições do lançamento e tira todas as dúvidas por ali mesmo.',
  },
  {
    number: '03',
    title: 'Agende a visita sem compromisso',
    description:
      'Se quiser conhecer o empreendimento, a visita é agendada com o corretor responsável pelo produto, sem compromisso.',
  },
];

@Component({
  selector: 'app-launch-journey',
  imports: [FaqAccordionComponent, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      id="como-funciona"
      aria-labelledby="launch-journey-heading"
      class="border-t border-border-subtle bg-canvas py-12 sm:py-16 lg:py-20 scroll-mt-28"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="space-y-6 sm:space-y-8">
          <h2 id="launch-journey-heading" class="type-display-lg text-ink">Como funciona</h2>

          <ol
            class="terraco-no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-6 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:mx-0 md:grid md:grid-cols-3 md:gap-0 md:divide-x md:divide-border-subtle md:overflow-visible md:border-y md:border-border-subtle md:px-0 md:pb-0"
          >
            @for (step of steps; track step.number) {
              <li
                class="flex w-[82vw] max-w-[320px] shrink-0 snap-start flex-col justify-between gap-4 border-t border-border-subtle pt-5 md:w-auto md:max-w-none md:border-t-0 md:px-6 md:py-6 md:first:pl-0 md:last:pr-0"
              >
                <div class="space-y-2.5">
                  <span class="inline-block type-ui-meta type-numeric text-brand">
                    {{ step.number }}
                  </span>
                  <h3 class="font-display text-lg font-medium leading-snug text-ink">
                    {{ step.title }}
                  </h3>
                  <p
                    class="type-ui-label font-normal leading-relaxed text-ink-muted sm:text-body-md"
                  >
                    {{ step.description }}
                  </p>
                </div>

                @if (step.isWhatsApp) {
                  <a
                    [href]="whatsappHref()"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="terraco-link-editorial inline-flex min-h-[44px] w-fit items-center gap-1.5 type-ui-label text-brand hover:text-brand-hover focus-visible:text-brand-hover"
                  >
                    <span>Chamar no WhatsApp</span>
                    <app-icon name="arrow-right" svgClass="terraco-link-arrow h-4 w-4 shrink-0" />
                  </a>
                }
              </li>
            }
          </ol>
        </div>

        <div
          id="perguntas-frequentes"
          class="mt-12 border-t border-border-subtle pt-12 sm:mt-14 sm:pt-14 scroll-mt-28"
        >
          <div class="max-w-3xl">
            <h2 id="launch-faq-heading" class="type-display-lg text-ink">Perguntas frequentes</h2>

            <app-faq-accordion
              class="mt-6 sm:mt-8"
              [items]="faqs"
              [idPrefix]="faqIdPrefix()"
              [resetKey]="slug()"
            />
          </div>
        </div>
      </div>
    </section>
  `,
})
export class LaunchJourneyComponent {
  readonly slug = input.required<string>();
  readonly whatsappHref = input.required<string>();

  readonly steps = LAUNCH_JOURNEY_STEPS;
  readonly faqs = LAUNCH_JOURNEY_FAQS;

  protected readonly faqIdPrefix = computed(() => `launch-faq-${this.slug() || 'item'}`);
}
