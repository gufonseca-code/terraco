import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface ErrorStateLink {
  readonly label: string;
  readonly route: string;
}

const DEFAULT_SECONDARY_LINKS: readonly ErrorStateLink[] = [
  { label: 'Ver lançamentos', route: '/lancamentos' },
  { label: 'Ver bairros', route: '/bairros' },
];

@Component({
  selector: 'app-error-state',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <section
      role="alert"
      aria-live="polite"
      class="flex items-center justify-center px-4 py-14 sm:px-6 sm:py-20"
    >
      <div
        class="w-full max-w-[520px] rounded-2xl border border-border-subtle bg-elevated px-6 py-9 text-center sm:px-8 sm:py-10"
      >
        <div
          aria-hidden="true"
          class="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="h-5 w-5"
          >
            <circle cx="12" cy="12" r="9" />
            <line x1="12" y1="8" x2="12" y2="12.5" />
            <circle cx="12" cy="16" r="0.6" fill="currentColor" />
          </svg>
        </div>

        <h2
          class="font-display text-[1.5rem] font-medium leading-title tracking-heading text-ink sm:text-[1.625rem]"
        >
          {{ title() }}
        </h2>

        <p
          class="mx-auto mt-2.5 max-w-[40ch] text-body-sm font-normal leading-editorial text-ink-muted"
        >
          {{ description() }}
        </p>

        <div class="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <button
            type="button"
            (click)="onRetry()"
            class="terraco-btn terraco-btn-moss inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-pill bg-brand px-6 py-2.5 text-ui-label font-medium leading-label text-ink-inverse transition-colors duration-150 motion-reduce:transition-none hover:bg-brand-hover"
          >
            {{ retryLabel() }}
          </button>

          @for (link of secondaryLinks(); track link.route) {
            <a
              [routerLink]="link.route"
              class="inline-flex min-h-[44px] items-center text-ui-label font-medium text-ink underline decoration-border-strong underline-offset-4 transition-colors duration-150 motion-reduce:transition-none hover:text-brand hover:decoration-brand"
            >
              {{ link.label }}
            </a>
          }
        </div>
      </div>
    </section>
  `,
})
export class ErrorStateComponent {
  readonly title = input<string>('Não foi possível carregar esta seção');
  readonly description = input<string>(
    'Houve uma falha temporária ao exibir esta seção. Tente novamente ou continue explorando os lançamentos em BH.',
  );
  readonly retryLabel = input<string>('Tentar novamente');
  readonly secondaryLinks = input<readonly ErrorStateLink[]>(DEFAULT_SECONDARY_LINKS);

  readonly retry = output<void>();

  protected onRetry(): void {
    this.retry.emit();
  }
}
