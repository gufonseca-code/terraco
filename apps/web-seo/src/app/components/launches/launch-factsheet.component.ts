import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Lancamento, formatCurrencyBRL } from '../../core';

export interface FactsheetRow {
  readonly label: string;
  readonly value: string;
  readonly tabular?: boolean;
  readonly isPlaceholder?: boolean;
}

const TABLE_PLACEHOLDER = 'Consulte a tabela atualizada';

function formatPriceRange(item: Lancamento): { value: string; isPlaceholder: boolean } {
  const minPrice = item.precoAPartirDe;
  if (typeof minPrice !== 'number' || minPrice <= 0) {
    return { value: TABLE_PLACEHOLDER, isPlaceholder: true };
  }

  const floorPlanPrices = (item.plantas ?? [])
    .map((planta) => planta.precoAPartirDe)
    .filter((price): price is number => typeof price === 'number' && price > 0);

  const maxFloorPlanPrice = floorPlanPrices.length > 0 ? Math.max(...floorPlanPrices) : null;

  if (maxFloorPlanPrice !== null && maxFloorPlanPrice > minPrice) {
    return {
      value: `${formatCurrencyBRL(minPrice)} a ${formatCurrencyBRL(maxFloorPlanPrice)}`,
      isPlaceholder: false,
    };
  }

  return {
    value: `A partir de ${formatCurrencyBRL(minPrice)}`,
    isPlaceholder: false,
  };
}

function formatQuartos(raw: string): { value: string; isPlaceholder: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: TABLE_PLACEHOLDER, isPlaceholder: true };
  }
  if (trimmed === '1 e 2 quartos com suíte') {
    return { value: '1 e 2 quartos · suíte nos de 2 quartos', isPlaceholder: false };
  }
  return { value: trimmed, isPlaceholder: false };
}

function formatEntrega(item: Lancamento): { value: string; isPlaceholder: boolean } {
  const entrega = item.entrega?.trim();
  if (entrega) {
    return { value: entrega, isPlaceholder: false };
  }

  const prazos = item.fluxoDireto?.prazosMeses;
  if (prazos && prazos.length > 0) {
    return { value: `Chaves no mês ${prazos.join(' ou ')}`, isPlaceholder: false };
  }

  return { value: TABLE_PLACEHOLDER, isPlaceholder: true };
}

@Component({
  selector: 'app-launch-factsheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      id="ficha-imovel"
      aria-labelledby="factsheet-heading"
      class="border-t border-border-subtle bg-canvas py-10 sm:py-12 lg:py-14 scroll-mt-28"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2
          id="factsheet-heading"
          class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
        >
          Ficha do imóvel
        </h2>

        <dl
          class="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-border-subtle bg-border-subtle sm:grid-cols-2"
        >
          @for (row of rows(); track row.label) {
            <div class="bg-elevated px-5 py-4 sm:px-6">
              <dt class="text-[12px] font-normal text-ink-muted sm:text-[13px]">
                {{ row.label }}
              </dt>
              <dd
                [class]="
                  row.isPlaceholder
                    ? 'mt-1 text-[14px] font-normal leading-[1.45] text-ink-muted sm:text-[15px]'
                    : 'mt-1 text-[14px] font-medium leading-[1.45] text-ink sm:text-[15px]'
                "
                [class.tabular-nums]="row.tabular"
              >
                {{ row.value }}
              </dd>
            </div>
          }
        </dl>
      </div>
    </section>
  `,
})
export class LaunchFactsheetComponent {
  readonly item = input.required<Lancamento>();

  readonly rows = computed<readonly FactsheetRow[]>(() => {
    const current = this.item();
    const price = formatPriceRange(current);
    const metragem = current.metragem.trim();
    const quartos = formatQuartos(current.quartos);
    const vagas = current.vagas.trim();
    const entrega = formatEntrega(current);

    return [
      {
        label: 'Preço',
        value: price.value,
        tabular: true,
        isPlaceholder: price.isPlaceholder,
      },
      {
        label: 'Metragem',
        value: metragem || TABLE_PLACEHOLDER,
        tabular: true,
        isPlaceholder: !metragem,
      },
      {
        label: 'Quartos',
        value: quartos.value,
        isPlaceholder: quartos.isPlaceholder,
      },
      {
        label: 'Vagas',
        value: vagas || TABLE_PLACEHOLDER,
        tabular: true,
        isPlaceholder: !vagas,
      },
      {
        label: 'Entrega',
        value: entrega.value,
        tabular: true,
        isPlaceholder: entrega.isPlaceholder,
      },
      {
        label: 'Condomínio',
        value: TABLE_PLACEHOLDER,
        isPlaceholder: true,
      },
      {
        label: 'ITBI',
        value: TABLE_PLACEHOLDER,
        isPlaceholder: true,
      },
      {
        label: 'Cartório',
        value: TABLE_PLACEHOLDER,
        isPlaceholder: true,
      },
    ];
  });
}
