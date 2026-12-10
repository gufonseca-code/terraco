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
  buildDownloadFilename,
  formatPriceOrConsult,
  type ContactChannelMode,
  type Lancamento,
  type LaunchDocItem,
  type LaunchFloorPlan,
} from '../../core';
import {
  M3ButtonDirective,
  M3GroupDirective,
  M3GroupItemDirective,
  M3MediaTileDirective,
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

let nextFloorPlanDetailsId = 0;

@Component({
  selector: 'app-launch-floor-plan-details',
  imports: [
    M3ButtonDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    M3MediaTileDirective,
    OnsiteLeadFormComponent,
    TerracoIconComponent,
    VisitSchedulePickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block lg:col-span-7',
  },
  templateUrl: './launch-floor-plan-details.component.html',
})
export class LaunchFloorPlanDetailsComponent {
  private readonly document = inject(DOCUMENT);
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly plan = input.required<LaunchFloorPlan>();

  readonly visitPanelId = `floor-plan-visit-panel-${++nextFloorPlanDetailsId}`;

  readonly openLightbox = output<void>();
  readonly inquirePlan = output<LaunchFloorPlan>();

  private readonly itemSlug = computed(() => this.item().slug);

  readonly visitContext = computed(() => createLaunchVisitContext(this.item()));

  readonly visitSchedulingOpen = linkedSignal<string, boolean>({
    source: this.itemSlug,
    computation: () => false,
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

  readonly visitMessage = computed(() =>
    buildLaunchVisitMessage(this.item(), this.visitSchedule(), this.plan()),
  );

  readonly visitWhatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(this.visitMessage()),
  );

  readonly planDownloadFilename = computed(() =>
    buildDownloadFilename(
      `${this.item().slug}-${this.plan().titulo}`,
      this.plan().imagem,
      'planta',
    ),
  );

  readonly bookUrl = computed(() => {
    const url = this.item().bookUrl?.trim();
    return url ? url : null;
  });

  readonly bookDownloadFilename = computed(() => {
    const url = this.bookUrl();
    if (!url) return 'book';
    return buildDownloadFilename(`${this.item().slug}-book`, url, 'book');
  });

  readonly planDocuments = computed<readonly LaunchDocItem[]>(() =>
    (this.item().plantasUrls ?? []).filter((doc) => doc.url.trim().length > 0),
  );

  readonly hasDocuments = computed(
    () => this.bookUrl() !== null || this.planDocuments().length > 0,
  );

  formatPrice(value: number): string {
    return formatPriceOrConsult(value);
  }

  getDocumentDownloadFilename(doc: LaunchDocItem): string {
    return buildDownloadFilename(`${this.item().slug}-${doc.titulo}`, doc.url, 'documento');
  }

  onInquirePlan(event: MouseEvent): void {
    event.preventDefault();
    this.inquirePlan.emit(this.plan());
  }

  toggleVisitScheduling(): void {
    const next = !this.visitSchedulingOpen();
    this.visitSchedulingOpen.set(next);
    if (next) {
      this.liveAnnouncer.announce(`Agendamento de visita aberto. ${this.visitMessage()}`);
    }
  }

  selectChannel(channel: ContactChannelMode): void {
    if (this.contactChannel() === channel) {
      return;
    }
    this.contactChannel.set(channel);
    this.liveAnnouncer.announce(
      channel === 'onsite'
        ? 'Canal alterado para solicitar agendamento no site.'
        : 'Canal alterado para WhatsApp.',
    );
  }

  onVisitScheduleChange(schedule: VisitScheduleSelection): void {
    this.visitSchedule.set(schedule);
    this.liveAnnouncer.announce(`Mensagem atualizada: ${this.visitMessage()}`);
  }

  onDownloadIcs(): void {
    const currentItem = this.item();
    const downloaded = downloadVisitIcs(
      {
        launchName: currentItem.nome,
        slug: currentItem.slug,
        neighborhood: currentItem.bairro,
        address: this.visitContext().address ?? currentItem.endereco,
        plan: this.plan(),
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
}
