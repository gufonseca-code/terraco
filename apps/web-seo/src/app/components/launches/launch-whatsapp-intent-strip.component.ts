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
  templateUrl: './launch-whatsapp-intent-strip.component.html',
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
