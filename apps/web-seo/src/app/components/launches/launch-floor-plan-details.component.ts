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
  UtmService,
  formatPriceOrConsult,
  type Lancamento,
  type LaunchFloorPlan,
} from '../../core';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3MediaTileDirective,
} from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

export type PlanIntentKey = 'tabela_planta' | 'simular_entrada' | 'agendar_visita';

interface PlanIntentOption {
  readonly key: PlanIntentKey;
  readonly label: string;
  readonly ctaLabel: string;
}

const PLAN_INTENT_OPTIONS: readonly [PlanIntentOption, ...PlanIntentOption[]] = [
  {
    key: 'tabela_planta',
    label: 'Tabela e disponibilidade',
    ctaLabel: 'Perguntar sobre esta planta no WhatsApp',
  },
  {
    key: 'simular_entrada',
    label: 'Simular entrada',
    ctaLabel: 'Simular entrada desta planta no WhatsApp',
  },
  {
    key: 'agendar_visita',
    label: 'Agendar visita',
    ctaLabel: 'Agendar visita para esta planta',
  },
];

@Component({
  selector: 'app-launch-floor-plan-details',
  imports: [M3ButtonDirective, M3ChipDirective, M3MediaTileDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block lg:col-span-7',
  },
  templateUrl: './launch-floor-plan-details.component.html',
})
export class LaunchFloorPlanDetailsComponent {
  private readonly utmService = inject(UtmService);

  readonly item = input.required<Lancamento>();
  readonly plan = input.required<LaunchFloorPlan>();

  readonly openLightbox = output<void>();

  private readonly itemSlug = computed(() => this.item().slug);
  readonly intentOptions = PLAN_INTENT_OPTIONS;

  readonly selectedIntent = linkedSignal<string, PlanIntentKey>({
    source: this.itemSlug,
    computation: () => 'tabela_planta',
  });

  readonly activeIntentOption = computed(
    () =>
      PLAN_INTENT_OPTIONS.find((opt) => opt.key === this.selectedIntent()) ??
      PLAN_INTENT_OPTIONS[0],
  );

  readonly activePlanWhatsappHref = computed(() => {
    const launch = this.item();
    const plan = this.plan();

    const priceText = plan.precoAPartirDe
      ? ` (a partir de ${formatPriceOrConsult(plan.precoAPartirDe)})`
      : '';
    const unitsText = plan.unidades ? `, ${plan.unidades}` : '';
    const intent = this.selectedIntent();

    if (intent === 'simular_entrada') {
      return this.utmService.buildWhatsAppUrl(
        `Oi! Quero simular entrada e fluxo de pagamento para a planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro})${priceText}.`,
      );
    }

    if (intent === 'agendar_visita') {
      return this.utmService.buildWhatsAppUrl(
        `Oi! Gostaria de agendar uma visita para conhecer a planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro}).`,
      );
    }

    return this.utmService.buildWhatsAppUrl(
      `Oi! Quero receber a tabela completa e disponibilidade da planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro})${priceText}.`,
    );
  });

  formatPrice(value: number): string {
    return formatPriceOrConsult(value);
  }

  selectIntent(intent: PlanIntentKey): void {
    this.selectedIntent.set(intent);
  }
}
