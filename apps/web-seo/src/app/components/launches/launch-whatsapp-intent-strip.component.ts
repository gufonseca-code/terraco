import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { UtmService, type Lancamento } from '../../core';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';

export type LaunchIntentKey =
  'tabela_condicoes' | 'agendar_visita' | 'duvida_plantas' | 'conhecer_bairro';

interface LaunchIntentOption {
  readonly key: LaunchIntentKey;
  readonly label: string;
  readonly buildMessage: (item: Lancamento) => string;
}

const LAUNCH_INTENT_OPTIONS: readonly [LaunchIntentOption, ...LaunchIntentOption[]] = [
  {
    key: 'tabela_condicoes',
    label: 'Tabela e disponibilidade',
    buildMessage: (item) =>
      `Oi! Quero receber a tabela atualizada e as condições do ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'agendar_visita',
    label: 'Agendar visita',
    buildMessage: (item) =>
      `Oi! Quero agendar uma visita para conhecer o ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'duvida_plantas',
    label: 'Dúvida sobre plantas',
    buildMessage: (item) =>
      `Oi! Tenho uma dúvida sobre as plantas e disponibilidades do ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'conhecer_bairro',
    label: 'Conhecer o bairro',
    buildMessage: (item) =>
      `Oi! Gostaria de saber mais sobre a localização e o entorno do ${item.nome} no bairro ${item.bairro}.`,
  },
];

@Component({
  selector: 'app-launch-whatsapp-intent-strip',
  imports: [M3ButtonDirective, M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <section
      aria-labelledby="launch-whatsapp-band-heading"
      class="bg-ink py-12 text-ink-inverse sm:py-16 lg:py-20"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12 xl:gap-16">
          <div class="space-y-3 lg:col-span-5">
            <span
              class="inline-flex items-center rounded-pill bg-accent px-3 py-1 text-[12px] font-medium leading-[1.3] text-ink"
            >
              Atendimento humano em BH
            </span>
            <h2
              id="launch-whatsapp-band-heading"
              class="max-w-md font-display text-[clamp(1.625rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking-[-0.025em] text-ink-inverse"
            >
              Converse direto sobre o {{ item().nome }}
            </h2>
            <p
              class="max-w-[46ch] text-[15px] font-normal leading-[1.55] text-ink-inverse/80 sm:text-base"
            >
              Escolha o assunto em 1 toque para abrir o WhatsApp com a mensagem pronta. Atendimento
              humano em BH, sem robô, sem formulário e sem repasse do seu número.
            </p>
          </div>

          <div
            class="border-t border-ink-inverse/15 pt-7 lg:col-span-7 lg:border-t-0 lg:border-l lg:border-ink-inverse/15 lg:pt-0 lg:pl-12 xl:pl-16"
          >
            <div
              role="group"
              aria-label="Assunto para conversa no WhatsApp"
              class="flex flex-wrap gap-2.5"
            >
              @for (option of intentOptions; track option.key) {
                @let active = selectedIntent() === option.key;
                <button
                  type="button"
                  appM3Chip
                  tone="dark"
                  [active]="active"
                  (click)="selectIntent(option.key)"
                  [attr.aria-pressed]="active"
                  class="inline-flex min-h-[44px] w-auto items-center px-4 py-2 text-left text-[13px] leading-[1.3] sm:min-h-[42px] sm:text-[14px]"
                >
                  <span>{{ option.label }}</span>
                </button>
              }
            </div>

            <div class="mt-6 border-t border-ink-inverse/15 pt-5 sm:mt-7 sm:pt-6">
              <p
                data-testid="launch-whatsapp-preview"
                class="max-w-[54ch] border-l-2 border-highlight pl-4 text-[15px] font-normal leading-[1.55] text-ink-inverse/90"
              >
                “{{ selectedIntentMessage() }}”
              </p>

              <a
                [href]="whatsappHref()"
                target="_blank"
                rel="noopener noreferrer"
                appM3Button
                variant="primary"
                class="mt-5 inline-flex min-h-[46px] w-fit items-center justify-center px-6 py-2.5 text-[14px] leading-[1.35]"
              >
                Abrir WhatsApp com esta mensagem
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class LaunchWhatsappIntentStripComponent {
  private readonly utmService = inject(UtmService);

  readonly item = input.required<Lancamento>();
  private readonly itemSlug = computed(() => this.item().slug);

  readonly intentOptions = LAUNCH_INTENT_OPTIONS;

  readonly selectedIntent = linkedSignal<string, LaunchIntentKey>({
    source: this.itemSlug,
    computation: () => 'tabela_condicoes',
  });

  readonly selectedIntentOption = computed<LaunchIntentOption>(() => {
    const currentKey = this.selectedIntent();
    return (
      LAUNCH_INTENT_OPTIONS.find((item) => item.key === currentKey) ?? LAUNCH_INTENT_OPTIONS[0]
    );
  });

  readonly selectedIntentMessage = computed(() =>
    this.selectedIntentOption().buildMessage(this.item()),
  );

  readonly whatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(this.selectedIntentMessage()),
  );

  selectIntent(intent: LaunchIntentKey): void {
    this.selectedIntent.set(intent);
  }
}
