import { Listbox, Option } from '@angular/aria/listbox';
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
  formatPriceOrConsult,
  type Lancamento,
  type LaunchFloorPlan,
  type LaunchMediaItem,
} from '../../core';
import { captureActiveElement } from '../shared/dialog.utils';
import { M3ChipDirective } from '../shared/m3-tactile.directives';
import { ImageLightboxComponent } from './image-lightbox.component';
import { LaunchFloorPlanDetailsComponent } from './launch-floor-plan-details.component';

@Component({
  selector: 'app-launch-floor-plans',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Listbox,
    Option,
    M3ChipDirective,
    ImageLightboxComponent,
    LaunchFloorPlanDetailsComponent,
  ],
  host: {
    class: 'block',
  },
  styles: `
    .m3e-plan-item {
      position: relative;
      border-radius: var(--radius-morph-pill);
      transition:
        border-radius var(--duration-spring-fast) var(--ease-spring-fast),
        background-color var(--duration-ui) var(--ease-ui),
        border-color var(--duration-ui) var(--ease-ui),
        color var(--duration-ui) var(--ease-ui),
        transform var(--duration-spring-fast) var(--ease-spring-fast);
    }

    .m3e-plan-item:not([aria-selected='true']):not(:last-child)::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      bottom: 0;
      height: 1px;
      background-color: var(--terraco-border-subtle);
      pointer-events: none;
    }

    .m3e-plan-item[aria-selected='true'] {
      border-radius: var(--radius-morph-active);
    }

    .m3e-plan-item:active {
      border-radius: var(--radius-m3-md);
      transform: scale(0.985);
    }

    @media (prefers-reduced-motion: reduce) {
      .m3e-plan-item,
      .m3e-plan-item:active {
        transition: none;
        transform: none;
      }
    }
  `,
  templateUrl: './launch-floor-plans.component.html',
})
export class LaunchFloorPlansComponent {
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly inquirePlan = output<LaunchFloorPlan>();
  private readonly itemSlug = computed(() => this.item().slug);

  readonly selectedCategory = linkedSignal({
    source: this.itemSlug,
    computation: () => 'Todas',
  });
  readonly selectedPlanId = linkedSignal<string, string | null>({
    source: this.itemSlug,
    computation: () => null,
  });
  readonly lightboxOpen = linkedSignal({
    source: this.itemSlug,
    computation: () => false,
  });
  readonly lightboxIndex = linkedSignal({
    source: this.itemSlug,
    computation: () => 0,
  });
  readonly lightboxOpener = linkedSignal<string, HTMLElement | null>({
    source: this.itemSlug,
    computation: () => null,
  });

  readonly plans = computed<readonly LaunchFloorPlan[]>(() => this.item().plantas ?? []);

  readonly hasPlans = computed(() => this.plans().length > 0);

  readonly categories = computed(() => {
    const allPlans = this.plans();
    const counts = new Map<string, number>();
    for (const plan of allPlans) {
      counts.set(plan.categoria, (counts.get(plan.categoria) ?? 0) + 1);
    }
    return [
      { name: 'Todas', count: allPlans.length },
      ...Array.from(counts.entries()).map(([name, count]) => ({ name, count })),
    ];
  });

  readonly filteredPlans = computed<readonly LaunchFloorPlan[]>(() => {
    const category = this.selectedCategory();
    const allPlans = this.plans();
    if (category === 'Todas') {
      return allPlans;
    }
    return allPlans.filter((plan) => plan.categoria === category);
  });

  readonly activePlan = computed<LaunchFloorPlan | null>(() => {
    const list = this.filteredPlans();
    if (list.length === 0) return null;
    const currentId = this.selectedPlanId();
    return list.find((plan) => plan.id === currentId) ?? list[0] ?? null;
  });

  readonly activePlanSelection = computed<string[]>(() => {
    const current = this.activePlan();
    return current ? [current.id] : [];
  });

  readonly filteredPlanMedia = computed<readonly LaunchMediaItem[]>(() =>
    this.filteredPlans().map((plan) => ({
      url: plan.imagem,
      alt: plan.alt,
      width: plan.width,
      height: plan.height,
    })),
  );

  formatPrice(value: number): string {
    return formatPriceOrConsult(value);
  }

  onPlanSelectionChange(values: readonly string[]): void {
    const nextId = values[0];
    if (!nextId || nextId === this.activePlan()?.id) {
      return;
    }
    this.selectPlan(nextId);
  }

  selectCategory(category: string): void {
    this.selectedCategory.set(category);
    const filtered = this.filteredPlans();
    const firstInCat = filtered[0] ?? null;
    this.selectedPlanId.set(firstInCat ? firstInCat.id : null);

    const countLabel =
      filtered.length === 1 ? '1 planta disponível' : `${filtered.length} plantas disponíveis`;
    const categoryLabel = category === 'Todas' ? 'Todas as categorias' : `Categoria ${category}`;
    const activeSummary = firstInCat
      ? ` Planta selecionada: ${firstInCat.titulo}, ${firstInCat.metragem}.`
      : '';
    this.liveAnnouncer.announce(`${categoryLabel}: ${countLabel}.${activeSummary}`);
  }

  selectPlan(planId: string): void {
    this.selectedPlanId.set(planId);
    const active = this.activePlan();
    if (active) {
      this.liveAnnouncer.announce(`Planta selecionada: ${active.titulo}, ${active.metragem}.`);
    }
  }

  openActivePlanLightbox(): void {
    const current = this.activePlan();
    if (!current) return;
    this.lightboxOpener.set(captureActiveElement());
    const index = this.filteredPlans().findIndex((p) => p.id === current.id);
    this.lightboxIndex.set(index >= 0 ? index : 0);
    this.lightboxOpen.set(true);
  }

  closeLightbox(): void {
    this.lightboxOpen.set(false);
  }
}
