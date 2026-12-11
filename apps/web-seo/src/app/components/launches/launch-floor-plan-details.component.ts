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
  type FloorPlanPriceRange,
  LiveAnnouncerService,
  UtmService,
  buildDownloadFilename,
  formatImageDimensions,
  formatImageDownloadLabel,
  formatPriceOrConsult,
  getImageFormatLabel,
  isSameOriginUrl,
  resolveFloorPlanPriceRange,
  type Lancamento,
  type LaunchDocItem,
  type LaunchFloorPlan,
} from '../../core';
import { captureActiveElement } from '../shared/dialog.utils';
import { M3ButtonDirective, M3MediaTileDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { VisitSchedulePickerComponent } from '../shared/visit-schedule-picker.component';
import {
  type VisitScheduleSelection,
  buildLaunchVisitMessage,
  createDefaultVisitSchedule,
  createLaunchVisitContext,
  downloadVisitIcs,
} from '../shared/visit-schedule.helpers';
import { LaunchFloorPlanPrintSheetComponent } from './launch-floor-plan-print-sheet.component';

let nextFloorPlanDetailsId = 0;

@Component({
  selector: 'app-launch-floor-plan-details',
  imports: [
    M3ButtonDirective,
    M3MediaTileDirective,
    TerracoIconComponent,
    VisitSchedulePickerComponent,
    LaunchFloorPlanPrintSheetComponent,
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

  readonly printSheetOpen = linkedSignal<string, boolean>({
    source: this.itemSlug,
    computation: () => false,
  });

  readonly printSheetOpener = linkedSignal<string, HTMLElement | null>({
    source: this.itemSlug,
    computation: () => null,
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

  readonly planPriceRange = computed<FloorPlanPriceRange | null>(() =>
    resolveFloorPlanPriceRange(this.plan(), this.item()),
  );

  readonly planDownloadFilename = computed(() =>
    buildDownloadFilename(
      `${this.item().slug}-${this.plan().titulo}`,
      this.plan().imagem,
      'planta',
    ),
  );

  readonly planImageFormat = computed(() => getImageFormatLabel(this.plan().imagem) ?? 'WebP');

  readonly planImageDimensions = computed(() =>
    formatImageDimensions(this.plan().width, this.plan().height),
  );

  readonly planDownloadLabel = computed(() => `Baixar imagem (${this.planImageFormat()})`);

  readonly planDownloadAriaLabel = computed(
    () =>
      `${formatImageDownloadLabel('Baixar imagem', this.plan().imagem, this.plan().width, this.plan().height)} — ${this.plan().titulo}`,
  );

  readonly isPlanImageSameOrigin = computed(() =>
    isSameOriginUrl(this.plan().imagem, this.document.defaultView?.location?.origin),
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

  readonly bookRequestWhatsappHref = computed(() => {
    const launch = this.item();
    const currentPlan = this.plan();
    const message = `Oi! Gostaria de receber o book oficial em PDF do ${launch.nome} (${launch.bairro}), especialmente os detalhes da planta ${currentPlan.titulo}.`;
    return this.utmService.buildWhatsAppUrl(message);
  });

  readonly planDocuments = computed<readonly LaunchDocItem[]>(() =>
    (this.item().plantasUrls ?? []).filter((doc) => doc.url.trim().length > 0),
  );

  readonly documentsStatusNote = computed(() =>
    this.bookUrl()
      ? 'Book oficial disponível em PDF · Ficha técnica desta planta pronta para imprimir'
      : 'Book da incorporadora em preparação · Ficha técnica desta planta pronta para imprimir',
  );

  formatPrice(value: number): string {
    return formatPriceOrConsult(value);
  }

  getDocumentDownloadFilename(doc: LaunchDocItem): string {
    return buildDownloadFilename(`${this.item().slug}-${doc.titulo}`, doc.url, 'documento');
  }

  isPdfDocument(url: string): boolean {
    const cleanPath = url.split(/[?#]/, 1)[0] ?? '';
    return cleanPath.toLowerCase().endsWith('.pdf');
  }

  openPrintSheet(): void {
    this.printSheetOpener.set(captureActiveElement());
    this.printSheetOpen.set(true);
    this.liveAnnouncer.announce(
      `Ficha técnica da planta ${this.plan().titulo} pronta para impressão.`,
    );
  }

  closePrintSheet(): void {
    this.printSheetOpen.set(false);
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
