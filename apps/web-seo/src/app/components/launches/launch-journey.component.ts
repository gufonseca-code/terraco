import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  linkedSignal,
  viewChildren,
} from '@angular/core';

export interface LaunchJourneyStep {
  readonly number: string;
  readonly title: string;
  readonly description: string;
  readonly isWhatsApp?: boolean;
}

export interface LaunchJourneyFaqItem {
  readonly question: string;
  readonly answer: string;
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

export const LAUNCH_JOURNEY_FAQS: readonly LaunchJourneyFaqItem[] = [
  {
    question: 'O que acontece depois que eu chamo no WhatsApp?',
    answer:
      'Você fala direto com o corretor, recebe a tabela atualizada e as condições do lançamento e tira suas dúvidas por ali mesmo, sem ligação e sem formulário. Se quiser visitar, a visita é agendada com o corretor responsável pelo produto.',
  },
  {
    question: 'Quanto é a entrada?',
    answer:
      'Depende do lançamento. O simulador de cada página mostra o sinal e as parcelas com os valores atuais.',
  },
  {
    question: 'Quais custos existem além do preço?',
    answer:
      'Além do preço, existem custos como ITBI, registro em cartório e condomínio, que variam por lançamento. Os valores e as condições estão na tabela atualizada e no simulador de cada página.',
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
            class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
          >
            Como funciona
          </h2>

          <ol
            class="terraco-no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-6 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:mx-0 md:grid md:grid-cols-3 md:gap-0 md:divide-x md:divide-border-subtle md:overflow-visible md:border-y md:border-border-subtle md:px-0 md:pb-0"
          >
            @for (step of steps; track step.number) {
              <li
                class="flex w-[82vw] max-w-[320px] shrink-0 snap-start flex-col justify-between gap-4 border-t border-border-subtle pt-5 md:w-auto md:max-w-none md:border-t-0 md:px-6 md:py-6 md:first:pl-0 md:last:pr-0"
              >
                <div class="space-y-2.5">
                  <span
                    class="inline-block font-sans text-[13px] font-medium tracking-[0.04em] text-brand tabular-nums"
                  >
                    {{ step.number }}
                  </span>
                  <h3 class="font-display text-[1.125rem] font-medium leading-[1.25] text-ink">
                    {{ step.title }}
                  </h3>
                  <p class="text-[14px] font-normal leading-[1.6] text-ink-muted sm:text-[15px]">
                    {{ step.description }}
                  </p>
                </div>

                @if (step.isWhatsApp) {
                  <a
                    [href]="whatsappHref()"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="terraco-link-editorial inline-flex min-h-[44px] w-fit items-center gap-1.5 text-[14px] font-medium text-brand hover:text-brand-hover focus-visible:text-brand-hover"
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
              class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
            >
              Perguntas frequentes
            </h2>

            <div class="terraco-m3-accordion-group mt-6 sm:mt-8">
              @for (faq of faqs; track faq.question; let i = $index) {
                @let isOpen = expandedFaqIndex() === i;
                <div class="terraco-m3-accordion-item" [attr.data-expanded]="isOpen">
                  <h3 class="font-sans">
                    <button
                      #faqTrigger
                      type="button"
                      [id]="faqIdPrefix() + '-trigger-' + i"
                      [attr.aria-expanded]="isOpen"
                      [attr.aria-controls]="faqIdPrefix() + '-panel-' + i"
                      (click)="toggleFaq(i)"
                      (keydown)="onFaqKeydown($event, i, faqs.length)"
                      class="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-medium leading-[1.45] text-ink transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-offset-[-2px]"
                    >
                      <span>{{ faq.question }}</span>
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
                    [id]="faqIdPrefix() + '-panel-' + i"
                    [attr.aria-labelledby]="faqIdPrefix() + '-trigger-' + i"
                    [attr.inert]="isOpen ? null : true"
                    class="terraco-m3-accordion-panel"
                  >
                    <div class="terraco-m3-accordion-body">
                      <div class="px-5 pb-5">
                        <p
                          class="border-t border-border-subtle/70 pt-3.5 text-[14px] font-normal leading-[1.65] text-ink-muted sm:text-[15px]"
                        >
                          {{ faq.answer }}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>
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

  readonly expandedFaqIndex = linkedSignal<string, number | null>({
    source: this.slug,
    computation: () => null,
  });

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
