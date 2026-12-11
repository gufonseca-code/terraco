import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { M3ButtonDirective } from './m3-tactile.directives';
import { TerracoIconComponent } from './terraco-icon.component';

export type InlineErrorHeadingLevel = 'h2' | 'h3' | 'p';

/**
 * Reusable inline recovery card for transient catalog or section load failures.
 * Renders an accessible `role="alert"` surface with a loading-aware retry button
 * and optional projected secondary links.
 */
@Component({
  selector: 'app-inline-error-recovery',
  imports: [M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <div
      role="alert"
      [attr.id]="cardId()"
      [attr.data-testid]="cardTestId()"
      [class]="containerClasses()"
    >
      <div class="max-w-xl space-y-3 text-left">
        @if (eyebrow().trim().length > 0) {
          <p class="type-ui-meta uppercase tracking-widest text-ink-muted">
            {{ eyebrow() }}
          </p>
        }

        @if (headingLevel() === 'h3') {
          <h3 class="type-heading-md text-ink">
            {{ heading() }}
          </h3>
        } @else if (headingLevel() === 'p') {
          <p class="type-heading-md text-ink">
            {{ heading() }}
          </p>
        } @else {
          <h2 class="type-heading-md text-ink">
            {{ heading() }}
          </h2>
        }

        <p class="type-body-md text-ink-muted">
          {{ message() }}
        </p>

        <div class="flex flex-wrap items-center gap-4 pt-2">
          <button
            type="button"
            appM3Button
            variant="tonal"
            tone="canvas"
            [disabled]="retrying()"
            [attr.aria-busy]="retrying() ? 'true' : null"
            (click)="retry.emit()"
            class="type-ui-label inline-flex min-h-[44px] items-center justify-center gap-2 px-5 py-2 disabled:cursor-wait disabled:opacity-70"
          >
            <app-icon name="refresh" svgClass="h-4 w-4 shrink-0" />
            <span>{{ retrying() ? retryingLabel() : retryLabel() }}</span>
          </button>

          <ng-content />
        </div>
      </div>
    </div>
  `,
})
export class InlineErrorRecoveryComponent {
  readonly eyebrow = input<string>('Instabilidade temporária');
  readonly heading = input.required<string>();
  readonly headingLevel = input<InlineErrorHeadingLevel>('h2');
  readonly message = input.required<string>();
  readonly retrying = input<boolean>(false);
  readonly retryLabel = input<string>('Tentar novamente');
  readonly retryingLabel = input<string>('Tentando novamente…');
  readonly compact = input<boolean>(false);
  readonly cardId = input<string | null>(null);
  readonly cardTestId = input<string | null>(null);

  readonly retry = output<void>();

  readonly containerClasses = computed(() =>
    this.compact()
      ? 'w-full rounded-lg border border-border-subtle bg-surface p-5 sm:p-6'
      : 'w-full rounded-lg border border-border-subtle bg-surface p-6 sm:p-8 lg:p-10',
  );
}
