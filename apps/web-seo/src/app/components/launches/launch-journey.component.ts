import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FaqAccordionComponent } from '../shared/faq-accordion.component';

interface LaunchJourneyStep {
  readonly number: string;
  readonly title: string;
  readonly description: string;
  readonly isWhatsApp?: boolean;
}

export interface LaunchJourneyFaqItem {
  readonly question: string;
  readonly answer: string;
}

const LAUNCH_JOURNEY_STEPS: readonly LaunchJourneyStep[] = [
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

export const LAUNCH_JOURNEY_FAQS: readonly LaunchJourneyFaqItem[] = [
  {
    question: 'O que acontece depois que eu chamo no WhatsApp?',
    answer:
      'Você fala direto com o corretor, recebe a tabela atualizada e as condições do lançamento e tira suas dúvidas por ali mesmo, sem ligação e sem formulário. Se quiser visitar, a visita é agendada com o corretor responsável pelo produto.',
  },
  {
    question: 'Quanto é a entrada?',
    answer:
      'Depende do lançamento. As condições de entrada e parcelamento variam conforme a tabela atualizada de cada empreendimento — solicite os detalhes pelo WhatsApp.',
  },
  {
    question: 'Quais custos existem além do preço?',
    answer:
      'Além do preço, existem custos como ITBI, registro em cartório e condomínio, que variam por lançamento. Os valores e as condições estão na tabela atualizada de cada empreendimento.',
  },
  {
    question: 'A visita tem algum compromisso?',
    answer: 'Não. A visita é sem compromisso. Você só agenda se quiser conhecer o empreendimento.',
  },
  {
    question: 'Preciso fazer cadastro?',
    answer: 'Não. Não pedimos cadastro nem formulário. A conversa é direta no WhatsApp.',
  },
];

@Component({
  selector: 'app-launch-journey',
  imports: [FaqAccordionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      id="como-funciona"
      aria-labelledby="launch-journey-heading"
      class="border-t border-border-subtle bg-canvas py-12 sm:py-16 lg:py-20 scroll-mt-28"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="space-y-6 sm:space-y-8">
          <h2
            id="launch-journey-heading"
            class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
          >
            Como funciona
          </h2>

          <ol class="grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-6">
            @for (step of steps; track step.number) {
              <li
                class="flex flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-border-subtle bg-elevated p-5 sm:p-6"
              >
                <div class="space-y-2.5">
                  <span
                    class="inline-block font-sans text-ui-meta font-medium tracking-caption text-brand tabular-nums"
                  >
                    {{ step.number }}
                  </span>
                  <h3 class="font-display text-[1.125rem] font-medium leading-compact text-ink">
                    {{ step.title }}
                  </h3>
                  <p
                    class="text-ui-label font-normal leading-editorial text-ink-muted sm:text-body-sm"
                  >
                    {{ step.description }}
                  </p>
                </div>

                @if (step.isWhatsApp) {
                  <a
                    [href]="whatsappHref()"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="terraco-link-editorial inline-flex min-h-[44px] w-fit items-center gap-1.5 text-ui-label font-medium text-brand hover:text-brand-hover focus-visible:text-brand-hover"
                  >
                    <span>Chamar no WhatsApp</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      class="terraco-link-arrow h-4 w-4 shrink-0"
                    >
                      <path d="M4.5 10h11" />
                      <path d="m11 5.5 4.5 4.5-4.5 4.5" />
                    </svg>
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
            <h2
              id="launch-faq-heading"
              class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
            >
              Perguntas frequentes
            </h2>

            <app-faq-accordion
              [items]="faqs"
              [triggerIdPrefix]="faqIdPrefix() + '-trigger'"
              [panelIdPrefix]="faqIdPrefix() + '-panel'"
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
