import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type TerracoIconName = 'arrow-right' | 'chevron-down' | 'close' | 'check' | 'heart';

interface IconDefinition {
  readonly viewBox: string;
  readonly paths: readonly string[];
  readonly defaultFill: 'none' | 'currentColor';
  readonly defaultStroke: 'currentColor' | 'none';
  readonly defaultStrokeWidth: number;
}

const ICON_REGISTRY: Record<TerracoIconName, IconDefinition> = {
  'arrow-right': {
    viewBox: '0 0 20 20',
    paths: ['M4.5 10h11', 'm11 5.5 4.5 4.5-4.5 4.5'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.8,
  },
  'chevron-down': {
    viewBox: '0 0 20 20',
    paths: ['m5.5 7.5 4.5 4.5 4.5-4.5'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.85,
  },
  close: {
    viewBox: '0 0 24 24',
    paths: ['M18 6 6 18', 'm6 6 12 12'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  check: {
    viewBox: '0 0 20 20',
    paths: ['M4.5 10.5 8 14l7.5-8'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 2,
  },
  heart: {
    viewBox: '0 0 24 24',
    paths: [
      'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 2,
  },
};

/**
 * Lightweight inline SVG icon primitive backed by a static path registry.
 * Renders SSR-safe SVG namespace elements with `aria-hidden="true"` by default
 * and `display: contents` on the host so the `<svg>` participates directly in
 * flex/grid layouts and existing `.terraco-link-arrow` / accordion CSS rules.
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
  },
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      [attr.viewBox]="definition().viewBox"
      [attr.fill]="resolvedFill()"
      [attr.stroke]="resolvedStroke()"
      [attr.stroke-width]="resolvedStrokeWidth()"
      [attr.stroke-linecap]="resolvedStroke() === 'none' ? null : 'round'"
      [attr.stroke-linejoin]="resolvedStroke() === 'none' ? null : 'round'"
      [attr.aria-hidden]="ariaHidden() ? 'true' : null"
      [attr.class]="svgClass()"
    >
      @for (d of definition().paths; track d) {
        <svg:path [attr.d]="d" />
      }
    </svg>
  `,
})
export class TerracoIconComponent {
  readonly name = input.required<TerracoIconName>();
  readonly svgClass = input<string>('h-4 w-4 shrink-0');
  readonly strokeWidth = input<number | string | null>(null);
  readonly filled = input<boolean>(false);
  readonly ariaHidden = input<boolean>(true);

  protected readonly definition = computed(() => ICON_REGISTRY[this.name()]);

  protected readonly resolvedFill = computed(() =>
    this.filled() ? 'currentColor' : this.definition().defaultFill,
  );

  protected readonly resolvedStroke = computed(() =>
    this.filled() ? 'none' : this.definition().defaultStroke,
  );

  protected readonly resolvedStrokeWidth = computed(() => {
    if (this.filled()) {
      return null;
    }
    return this.strokeWidth() ?? this.definition().defaultStrokeWidth;
  });
}
