import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface NeighborhoodGuideNavItem {
  readonly label: string;
  readonly route: string;
}

export type NeighborhoodGuidesNavVariant = 'footer' | 'catalog' | 'discovery';

@Component({
  selector: 'app-neighborhood-guides-nav',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    @if (guides().length > 0) {
      <nav [attr.aria-label]="ariaLabel()" [class]="navClass()">
        <span [class]="headingClass()">{{ heading() }}</span>
        @for (guide of guides(); track guide.route) {
          <a [routerLink]="guide.route" [class]="linkClass()">
            {{ guide.label }}
          </a>
        }
      </nav>
    }
  `,
})
export class NeighborhoodGuidesNavComponent {
  readonly ariaLabel = input.required<string>();
  readonly guides = input.required<readonly NeighborhoodGuideNavItem[]>();
  readonly heading = input<string>('Guias de bairros em BH');
  readonly variant = input<NeighborhoodGuidesNavVariant>('catalog');

  protected readonly navClass = computed(() => {
    switch (this.variant()) {
      case 'footer':
        return 'flex flex-wrap items-center gap-x-5 gap-y-1';
      case 'discovery':
        return 'flex flex-wrap items-center gap-x-6 gap-y-1 text-ui-label';
      case 'catalog':
        return 'mt-12 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border-subtle pt-6 text-ui-label';
    }
  });

  protected readonly headingClass = computed(() =>
    this.variant() === 'footer' ? 'text-ink/75' : 'font-medium text-ink',
  );

  protected readonly linkClass = computed(() => {
    switch (this.variant()) {
      case 'footer':
        return 'terraco-link-nav inline-flex min-h-[44px] items-center px-3 text-ink/85 hover:text-ink focus-visible:text-ink';
      case 'discovery':
        return 'terraco-link-nav inline-flex min-h-[44px] items-center px-3 font-normal text-ink-muted hover:text-ink focus-visible:text-ink';
      case 'catalog':
        return 'terraco-link-nav inline-flex min-h-[44px] items-center px-3 font-normal text-ink-muted hover:text-ink focus-visible:text-ink sm:min-h-[40px]';
    }
  });
}
