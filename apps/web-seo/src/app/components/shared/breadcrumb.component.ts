import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface BreadcrumbItem {
  readonly label: string;
  readonly route?: string | readonly string[];
}

/**
 * Shared structural breadcrumb navigation with 44px minimum touch targets on all
 * viewports (WCAG 2.2 touch-floor compliance).
 */
@Component({
  selector: 'app-breadcrumb',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <nav aria-label="Navegação estrutural" [class]="navClass()">
      <ol
        class="type-ui-meta flex flex-wrap items-center gap-x-2 gap-y-0 font-normal text-ink-muted"
      >
        @for (item of items(); track item.label; let isLast = $last) {
          @if (!$first) {
            <li aria-hidden="true" class="text-ink-muted/60">/</li>
          }
          @if (!isLast && item.route !== undefined) {
            <li>
              <a
                [routerLink]="item.route"
                class="inline-flex min-h-[44px] min-w-[44px] items-center transition-colors duration-150 motion-reduce:transition-none hover:text-ink"
              >
                {{ item.label }}
              </a>
            </li>
          } @else {
            <li aria-current="page" class="inline-flex min-h-[44px] items-center text-ink">
              {{ item.label }}
            </li>
          }
        }
      </ol>
    </nav>
  `,
})
export class BreadcrumbComponent {
  readonly items = input.required<readonly BreadcrumbItem[]>();
  readonly navClass = input<string>('');
}
