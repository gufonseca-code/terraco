import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface NeighborhoodGuideLink {
  readonly label: string;
  readonly route: string;
}

export type NeighborhoodGuidesNavVariant = 'discovery' | 'catalog' | 'footer';

@Component({
  selector: 'app-neighborhood-guides-nav',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <nav [attr.aria-label]="ariaLabel()" [class]="navClasses()">
      <span [class]="headingClasses()">{{ heading() }}</span>
      @for (guide of guides(); track guide.route) {
        <a [routerLink]="guide.route" [class]="linkClasses()">
          {{ guide.label }}
        </a>
      }
    </nav>
  `,
})
export class NeighborhoodGuidesNavComponent {
  readonly ariaLabel = input.required<string>();
  readonly guides = input.required<readonly NeighborhoodGuideLink[]>();
  readonly heading = input<string>('Guias de bairros em BH');
  readonly variant = input<NeighborhoodGuidesNavVariant>('discovery');

  readonly navClasses = computed(() => {
    switch (this.variant()) {
      case 'catalog':
        return 'mt-12 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border-subtle pt-6 text-ui-label';
      case 'footer':
        return 'flex flex-wrap items-center gap-x-5 gap-y-1';
      case 'discovery':
      default:
        return 'flex flex-wrap items-center gap-x-6 gap-y-1 text-ui-label';
    }
  });

  readonly headingClasses = computed(() =>
    this.variant() === 'footer' ? 'text-ink/75' : 'font-medium text-ink',
  );

  readonly linkClasses = computed(() => {
    switch (this.variant()) {
      case 'footer':
        return 'terraco-link-nav inline-flex min-h-[44px] items-center px-3 text-ink/85 hover:text-ink focus-visible:text-ink';
      case 'catalog':
        return 'terraco-link-nav inline-flex min-h-[44px] items-center px-3 font-normal text-ink-muted hover:text-ink focus-visible:text-ink sm:min-h-[40px]';
      case 'discovery':
      default:
        return 'terraco-link-nav inline-flex min-h-[44px] items-center px-3 font-normal text-ink-muted hover:text-ink focus-visible:text-ink';
    }
  });
}
