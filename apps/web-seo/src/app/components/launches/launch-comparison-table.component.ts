import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BRL_CURRENCY_FORMATTER,
  type Lancamento,
  type LancamentoSummary,
  formatCurrencyBRL,
  formatPriceOrConsult,
  normalizeSearchText,
  parseAreaRange,
} from '../../core';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

const EMPTY_HYDRATING_SLUGS: ReadonlySet<string> = new Set();

export type ComparisonRowKey =
  | 'estagio'
  | 'quartos'
  | 'metragem'
  | 'tipologias'
  | 'vagas'
  | 'entrega'
  | 'preco'
  | 'precoMetroQuadrado'
  | 'entradaMinima'
  | 'condominioEstimado'
  | 'iptuEstimado'
  | 'construtora'
  | 'condicoesEspeciais'
  | 'diferenciais';

export function getLaunchSpecialConditions(
  launch: Lancamento | LancamentoSummary,
): readonly string[] {
  return 'condicoesEspeciais' in launch && Array.isArray(launch.condicoesEspeciais)
    ? launch.condicoesEspeciais
    : [];
}

export function getLaunchHighlights(launch: Lancamento | LancamentoSummary): readonly string[] {
  return 'diferenciais' in launch && Array.isArray(launch.diferenciais) ? launch.diferenciais : [];
}

export function getLaunchMinimumDownPayment(
  launch: Lancamento | LancamentoSummary,
): number | undefined {
  if (
    'entradaMinima' in launch &&
    typeof launch.entradaMinima === 'number' &&
    Number.isFinite(launch.entradaMinima) &&
    launch.entradaMinima > 0
  ) {
    return launch.entradaMinima;
  }
  return undefined;
}

export function hasExplicitPricePerSqm(launch: Lancamento | LancamentoSummary): boolean {
  return (
    'precoMetroQuadrado' in launch &&
    typeof launch.precoMetroQuadrado === 'string' &&
    launch.precoMetroQuadrado.trim().length > 0
  );
}

export function formatComparisonPricePerSqm(launch: Lancamento | LancamentoSummary): string {
  if ('precoMetroQuadrado' in launch && typeof launch.precoMetroQuadrado === 'string') {
    const explicit = launch.precoMetroQuadrado.trim();
    if (explicit) {
      return explicit;
    }
  }

  const basePrice = launch.precoAPartirDe;
  if (typeof basePrice !== 'number' || !Number.isFinite(basePrice) || basePrice <= 0) {
    return 'Sob consulta';
  }

  const { minArea } = parseAreaRange(launch.metragem);
  if (minArea === null || !Number.isFinite(minArea) || minArea <= 0) {
    return 'Sob consulta';
  }

  const computedPricePerSqm = basePrice / minArea;
  if (!Number.isFinite(computedPricePerSqm) || computedPricePerSqm <= 0) {
    return 'Sob consulta';
  }

  return `Aprox. ${BRL_CURRENCY_FORMATTER.format(computedPricePerSqm)}/m²`;
}

export function formatComparisonValue(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : 'Sob consulta';
}

export function formatComparisonPrice(value: number | undefined): string {
  return formatPriceOrConsult(value);
}

export function getLaunchEstimatedCondo(
  launch: Lancamento | LancamentoSummary,
): number | undefined {
  const value = launch.custosMensaisEstimados?.condominioMensal;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

export function getLaunchEstimatedIptu(launch: Lancamento | LancamentoSummary): number | undefined {
  const value = launch.custosMensaisEstimados?.iptuMensal;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

export function formatComparisonMonthlyCost(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 'Sob consulta';
  }
  return `${formatCurrencyBRL(value)}/mês`;
}

function hasDistinctValues(values: readonly string[]): boolean {
  if (values.length < 2) {
    return false;
  }
  const normalized = new Set(values.map((value) => normalizeSearchText(value)));
  return normalized.size > 1;
}

@Component({
  selector: 'app-launch-comparison-table',
  imports: [RouterLink, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-comparison-table.component.html',
})
export class LaunchComparisonTableComponent {
  readonly launches = input.required<readonly (Lancamento | LancamentoSummary)[]>();
  readonly hydratingSlugs = input<ReadonlySet<string>>(EMPTY_HYDRATING_SLUGS);
  readonly stickyBgClass = input<string>('bg-canvas');
  readonly removeLabel = input<string>('Remover');
  readonly removeAriaSuffix = input<string>('do comparativo');

  readonly removeRequested = output<{ readonly slug: string; readonly index: number }>();
  readonly launchNavigated = output<string>();

  readonly highlightDifferencesOnly = signal<boolean>(false);

  private readonly removeButtonRefs = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');

  readonly canToggleDifferences = computed(() => this.launches().length >= 2);

  readonly isDifferencesOnlyActive = computed(
    () => this.canToggleDifferences() && this.highlightDifferencesOnly(),
  );

  readonly hasAnySpecialConditions = computed(() =>
    this.launches().some((launch) => this.getCondicoesEspeciais(launch).length > 0),
  );

  readonly isAnyHydrating = computed(() =>
    this.launches().some((launch) => this.hydratingSlugs().has(launch.slug)),
  );

  readonly showSpecialConditionsRow = computed(
    () => this.hasAnySpecialConditions() || this.isAnyHydrating(),
  );

  readonly rowDifferences = computed<Record<ComparisonRowKey, boolean>>(() => {
    const items = this.launches();
    if (items.length < 2) {
      return {
        estagio: false,
        quartos: false,
        metragem: false,
        tipologias: false,
        vagas: false,
        entrega: false,
        preco: false,
        precoMetroQuadrado: false,
        entradaMinima: false,
        condominioEstimado: false,
        iptuEstimado: false,
        construtora: false,
        condicoesEspeciais: false,
        diferenciais: false,
      };
    }

    const hydrating = this.hydratingSlugs();

    const precoM2Differs =
      items.some((launch) => hydrating.has(launch.slug) && !hasExplicitPricePerSqm(launch)) ||
      hasDistinctValues(items.map((launch) => formatComparisonPricePerSqm(launch)));

    const entradaMinimaDiffers =
      items.some(
        (launch) => hydrating.has(launch.slug) && getLaunchMinimumDownPayment(launch) === undefined,
      ) ||
      hasDistinctValues(
        items.map((launch) => formatComparisonPrice(getLaunchMinimumDownPayment(launch))),
      );

    const condicoesDiffers =
      items.some(
        (launch) => hydrating.has(launch.slug) && getLaunchSpecialConditions(launch).length === 0,
      ) ||
      hasDistinctValues(
        items.map((launch) => getLaunchSpecialConditions(launch).slice(0, 2).join('|')),
      );

    const diferenciaisDiffers =
      items.some(
        (launch) => hydrating.has(launch.slug) && getLaunchHighlights(launch).length === 0,
      ) ||
      hasDistinctValues(items.map((launch) => getLaunchHighlights(launch).slice(0, 3).join('|')));

    return {
      estagio: hasDistinctValues(items.map((launch) => formatComparisonValue(launch.badge))),
      quartos: hasDistinctValues(items.map((launch) => formatComparisonValue(launch.quartos))),
      metragem: hasDistinctValues(items.map((launch) => formatComparisonValue(launch.metragem))),
      tipologias: hasDistinctValues(
        items.map((launch) => formatComparisonValue(launch.tipologias)),
      ),
      vagas: hasDistinctValues(items.map((launch) => formatComparisonValue(launch.vagas))),
      entrega: hasDistinctValues(items.map((launch) => formatComparisonValue(launch.entrega))),
      preco: hasDistinctValues(items.map((launch) => formatComparisonPrice(launch.precoAPartirDe))),
      precoMetroQuadrado: precoM2Differs,
      entradaMinima: entradaMinimaDiffers,
      condominioEstimado: hasDistinctValues(
        items.map((launch) => formatComparisonMonthlyCost(getLaunchEstimatedCondo(launch))),
      ),
      iptuEstimado: hasDistinctValues(
        items.map((launch) => formatComparisonMonthlyCost(getLaunchEstimatedIptu(launch))),
      ),
      construtora: hasDistinctValues(
        items.map((launch) => formatComparisonValue(launch.construtora)),
      ),
      condicoesEspeciais: condicoesDiffers,
      diferenciais: diferenciaisDiffers,
    };
  });

  readonly hasAnyVisibleDifference = computed(() => {
    const diffs = this.rowDifferences();
    return (
      diffs.estagio ||
      diffs.quartos ||
      diffs.metragem ||
      diffs.tipologias ||
      diffs.vagas ||
      diffs.entrega ||
      diffs.preco ||
      diffs.precoMetroQuadrado ||
      diffs.entradaMinima ||
      diffs.condominioEstimado ||
      diffs.iptuEstimado ||
      diffs.construtora ||
      (this.showSpecialConditionsRow() && diffs.condicoesEspeciais) ||
      diffs.diferenciais
    );
  });

  readonly stickyToolbarClass = computed(
    () =>
      `sticky left-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5 sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyThumbnailSpacerClass = computed(
    () => `sticky left-0 z-10 w-36 px-4 pt-4 pb-2 sm:w-44 sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyHeaderCellClass = computed(
    () =>
      `type-ui-meta sticky top-0 left-0 z-30 w-36 border-b border-border-subtle px-4 py-3 align-bottom font-medium text-ink-muted shadow-[inset_0_-1px_0_var(--color-border-subtle)] sm:w-44 sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyLaunchHeaderCellClass = computed(
    () =>
      `sticky top-0 z-20 min-w-[220px] border-b border-border-subtle px-4 py-3 align-top font-normal shadow-[inset_0_-1px_0_var(--color-border-subtle)] sm:px-5 ${this.stickyBgClass()}`,
  );

  readonly stickyRowHeaderClass = computed(
    () =>
      `sticky left-0 z-10 px-4 py-3.5 align-top font-medium text-ink-muted sm:px-6 ${this.stickyBgClass()}`,
  );

  readonly stickyTallRowHeaderClass = computed(
    () =>
      `sticky left-0 z-10 px-4 py-4 align-top font-medium text-ink-muted sm:px-6 ${this.stickyBgClass()}`,
  );

  toggleHighlightDifferencesOnly(): void {
    this.highlightDifferencesOnly.update((active) => !active);
  }

  shouldShowRow(key: ComparisonRowKey): boolean {
    return !this.isDifferencesOnlyActive() || this.rowDifferences()[key];
  }

  isRowHighlighted(key: ComparisonRowKey): boolean {
    return this.isDifferencesOnlyActive() && this.rowDifferences()[key];
  }

  getRowClass(key: ComparisonRowKey): string | null {
    return this.isRowHighlighted(key) ? 'bg-surface/60' : null;
  }

  getStickyRowHeaderClass(key: ComparisonRowKey, tall = false): string {
    const base = tall ? this.stickyTallRowHeaderClass() : this.stickyRowHeaderClass();
    return this.isRowHighlighted(key) ? `${base} border-l-2 border-brand text-ink` : base;
  }

  getRemoveButtonElements(): HTMLButtonElement[] {
    return this.removeButtonRefs().map((ref) => ref.nativeElement);
  }

  isSlugHydrating(slug: string): boolean {
    return this.hydratingSlugs().has(slug);
  }

  onRemoveClick(slug: string, index: number): void {
    this.removeRequested.emit({ slug, index });
  }

  onLaunchClick(slug: string): void {
    this.launchNavigated.emit(slug);
  }

  getCondicoesEspeciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return getLaunchSpecialConditions(launch);
  }

  getDiferenciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return getLaunchHighlights(launch);
  }

  getEntradaMinima(launch: Lancamento | LancamentoSummary): number | undefined {
    return getLaunchMinimumDownPayment(launch);
  }

  hasExplicitPricePerSqm(launch: Lancamento | LancamentoSummary): boolean {
    return hasExplicitPricePerSqm(launch);
  }

  formatPricePerSqm(launch: Lancamento | LancamentoSummary): string {
    return formatComparisonPricePerSqm(launch);
  }

  formatValue(value: string | undefined): string {
    return formatComparisonValue(value);
  }

  formatPrice(value: number | undefined): string {
    return formatComparisonPrice(value);
  }

  formatCondominioEstimado(launch: Lancamento | LancamentoSummary): string {
    return formatComparisonMonthlyCost(getLaunchEstimatedCondo(launch));
  }

  formatIptuEstimado(launch: Lancamento | LancamentoSummary): string {
    return formatComparisonMonthlyCost(getLaunchEstimatedIptu(launch));
  }
}
