import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  buildDownloadFilename,
  formatPriceOrConsult,
  type Lancamento,
  type LaunchDocItem,
  type LaunchFloorPlan,
} from '../../core';
import { M3ButtonDirective, M3MediaTileDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

@Component({
  selector: 'app-launch-floor-plan-details',
  imports: [M3ButtonDirective, M3MediaTileDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block lg:col-span-7',
  },
  templateUrl: './launch-floor-plan-details.component.html',
})
export class LaunchFloorPlanDetailsComponent {
  readonly item = input.required<Lancamento>();
  readonly plan = input.required<LaunchFloorPlan>();

  readonly openLightbox = output<void>();
  readonly inquirePlan = output<LaunchFloorPlan>();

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
}
