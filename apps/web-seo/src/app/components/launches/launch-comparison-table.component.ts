import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { type Lancamento, type LancamentoSummary, formatPriceOrConsult } from '../../core';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';

const EMPTY_HYDRATING_SLUGS: ReadonlySet<string> = new Set();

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

export function formatComparisonValue(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : 'Sob consulta';
}

export function formatComparisonPrice(value: number | undefined): string {
  return formatPriceOrConsult(value);
}

@Component({
  selector: 'app-launch-comparison-table',
  imports: [RouterLink, M3ButtonDirective],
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

  private readonly removeButtonRefs = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');

  readonly hasAnySpecialConditions = computed(() =>
    this.launches().some((launch) => this.getCondicoesEspeciais(launch).length > 0),
  );

  readonly isAnyHydrating = computed(() =>
    this.launches().some((launch) => this.hydratingSlugs().has(launch.slug)),
  );

  readonly showSpecialConditionsRow = computed(
    () => this.hasAnySpecialConditions() || this.isAnyHydrating(),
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

  formatValue(value: string | undefined): string {
    return formatComparisonValue(value);
  }

  formatPrice(value: number | undefined): string {
    return formatComparisonPrice(value);
  }
}
