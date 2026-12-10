import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  LiveAnnouncerService,
  UtmService,
  formatPriceOrConsult,
  type ContactChannelMode,
  type Lancamento,
  type LaunchFloorPlan,
} from '../../core';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import { OnsiteLeadFormComponent } from '../shared/onsite-lead-form.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { VisitSchedulePickerComponent } from '../shared/visit-schedule-picker.component';
import {
  type VisitScheduleSelection,
  buildLaunchVisitMessage,
  createDefaultVisitSchedule,
  createLaunchVisitContext,
  downloadVisitIcs,
} from '../shared/visit-schedule.helpers';

export type LaunchIntentKey =
  'tabela_condicoes' | 'agendar_visita' | 'duvida_plantas' | 'conhecer_bairro';

interface LaunchIntentOption {
  readonly key: LaunchIntentKey;
  readonly label: string;
  readonly buildMessage: (item: Lancamento, plan: LaunchFloorPlan | null) => string;
}

function formatPlanDescriptor(plan: LaunchFloorPlan): string {
  const unitsText = plan.unidades ? `, ${plan.unidades}` : '';
  return `${plan.titulo} (${plan.metragem}${unitsText})`;
}

function formatPlanPriceSuffix(plan: LaunchFloorPlan): string {
  return plan.precoAPartirDe ? ` (a partir de ${formatPriceOrConsult(plan.precoAPartirDe)})` : '';
}

const LAUNCH_INTENT_OPTIONS: readonly [LaunchIntentOption, ...LaunchIntentOption[]] = [
  {
    key: 'tabela_condicoes',
    label: 'Tabela e disponibilidade',
    buildMessage: (item, plan) =>
      plan
        ? `Oi! Quero receber a tabela atualizada e as condições da planta ${formatPlanDescriptor(plan)} do ${item.nome} (${item.bairro})${formatPlanPriceSuffix(plan)}.`
        : `Oi! Quero receber a tabela atualizada e as condições do ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'agendar_visita',
    label: 'Agendar visita',
    buildMessage: (item, plan) =>
      plan
        ? `Oi! Quero agendar uma visita para conhecer a planta ${formatPlanDescriptor(plan)} do ${item.nome} (${item.bairro}).`
        : `Oi! Quero agendar uma visita para conhecer o ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'duvida_plantas',
    label: 'Dúvida sobre plantas',
    buildMessage: (item, plan) =>
      plan
        ? `Oi! Tenho uma dúvida sobre a planta ${formatPlanDescriptor(plan)} do ${item.nome} (${item.bairro})${formatPlanPriceSuffix(plan)}.`
        : `Oi! Tenho uma dúvida sobre as plantas e disponibilidades do ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'conhecer_bairro',
    label: 'Conhecer o bairro',
    buildMessage: (item, plan) =>
      plan
        ? `Oi! Gostaria de saber mais sobre a localização e o entorno do ${item.nome} no bairro ${item.bairro}, pensando na planta ${plan.titulo} (${plan.metragem}).`
        : `Oi! Gostaria de saber mais sobre a localização e o entorno do ${item.nome} no bairro ${item.bairro}.`,
  },
];

@Component({
  selector: 'app-launch-whatsapp-intent-strip',
  imports: [
    M3ButtonDirective,
    M3ChipDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    OnsiteLeadFormComponent,
    TerracoIconComponent,
    VisitSchedulePickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-whatsapp-intent-strip.component.html',
})
export class LaunchWhatsappIntentStripComponent {
  private readonly document = inject(DOCUMENT);
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly selectedPlan = input<LaunchFloorPlan | null>(null);
  readonly clearSelectedPlan = output<void>();

  private readonly itemSlug = computed(() => this.item().slug);

  readonly visitContext = computed(() => createLaunchVisitContext(this.item()));

  readonly intentOptions = LAUNCH_INTENT_OPTIONS;

  readonly activePlan = linkedSignal<
    { slug: string; plan: LaunchFloorPlan | null },
    LaunchFloorPlan | null
  >({
    source: () => ({ slug: this.itemSlug(), plan: this.selectedPlan() }),
    computation: ({ plan }) => plan,
  });

  readonly selectedIntent = linkedSignal<string, LaunchIntentKey>({
    source: this.itemSlug,
    computation: () => 'tabela_condicoes',
  });

  readonly contactChannel = linkedSignal<string, ContactChannelMode>({
    source: this.itemSlug,
    computation: () => 'whatsapp',
  });

  readonly visitSchedule = linkedSignal<
    { slug: string; decoradoDisponivel?: boolean },
    VisitScheduleSelection
  >({
    source: () => ({
      slug: this.itemSlug(),
      decoradoDisponivel: this.visitContext().decoradoDisponivel,
    }),
    computation: ({ decoradoDisponivel }) =>
      createDefaultVisitSchedule(new Date(), { decoradoDisponivel }),
  });

  readonly isVisitIntent = computed(() => this.selectedIntent() === 'agendar_visita');

  readonly selectedIntentOption = computed<LaunchIntentOption>(() => {
    const currentKey = this.selectedIntent();
    return (
      LAUNCH_INTENT_OPTIONS.find((item) => item.key === currentKey) ?? LAUNCH_INTENT_OPTIONS[0]
    );
  });

  readonly selectedIntentMessage = computed(() => {
    if (this.isVisitIntent()) {
      return buildLaunchVisitMessage(this.item(), this.visitSchedule(), this.activePlan());
    }
    return this.selectedIntentOption().buildMessage(this.item(), this.activePlan());
  });

  readonly whatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(this.selectedIntentMessage()),
  );

  selectIntent(intent: LaunchIntentKey): void {
    this.selectedIntent.set(intent);
    if (intent === 'agendar_visita') {
      this.liveAnnouncer.announce(
        `Agendamento de visita selecionado. ${this.selectedIntentMessage()}`,
      );
    }
  }

  selectChannel(channel: ContactChannelMode): void {
    if (this.contactChannel() === channel) {
      return;
    }
    this.contactChannel.set(channel);
    this.liveAnnouncer.announce(
      channel === 'onsite'
        ? 'Canal alterado para solicitar retorno no site.'
        : 'Canal alterado para WhatsApp.',
    );
  }

  onVisitScheduleChange(schedule: VisitScheduleSelection): void {
    this.visitSchedule.set(schedule);
    this.liveAnnouncer.announce(`Mensagem atualizada: ${this.selectedIntentMessage()}`);
  }

  onDownloadIcs(): void {
    const currentItem = this.item();
    const downloaded = downloadVisitIcs(
      {
        launchName: currentItem.nome,
        slug: currentItem.slug,
        neighborhood: currentItem.bairro,
        address: this.visitContext().address ?? currentItem.endereco,
        plan: this.activePlan(),
        schedule: this.visitSchedule(),
      },
      this.document,
    );
    if (downloaded) {
      this.liveAnnouncer.announce(
        `Lembrete de visita para ${currentItem.nome} baixado em formato .ics.`,
      );
    }
  }

  onClearPlan(): void {
    this.activePlan.set(null);
    this.clearSelectedPlan.emit();
  }
}
