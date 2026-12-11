import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type TerracoIconName =
  | 'arrow-right'
  | 'arrow-down'
  | 'arrow-up-right'
  | 'chevron-up'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'close'
  | 'check'
  | 'heart'
  | 'search'
  | 'map-pin'
  | 'gallery'
  | 'expand'
  | 'download'
  | 'minus'
  | 'plus'
  | 'refresh'
  | 'calendar'
  | 'share'
  | 'sliders'
  | 'video'
  | 'whatsapp';

export const ICON_SPRITE_PATH = '/images/icons-sprite.svg';

const DEFAULT_VIEW_BOX = '0 0 24 24';
const DEFAULT_STROKE_WIDTH = 1.75;

/**
 * Lightweight SVG icon primitive backed by the external `/images/icons-sprite.svg`
 * symbol sheet. Renders SSR-safe `<svg><use href="..."></use></svg>` with
 * `aria-hidden="true"` by default and `display: contents` on the host so the
 * `<svg>` participates directly in flex/grid layouts and existing
 * `.terraco-link-arrow` / accordion CSS rules without duplicating `<path>`
 * markup across SSR HTML.
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'contents',
  },
  template: `
    <svg
      [attr.viewBox]="viewBox"
      [attr.fill]="resolvedFill()"
      [attr.stroke]="resolvedStroke()"
      [attr.stroke-width]="resolvedStrokeWidth()"
      [attr.stroke-linecap]="resolvedStroke() === 'none' ? null : 'round'"
      [attr.stroke-linejoin]="resolvedStroke() === 'none' ? null : 'round'"
      [attr.aria-hidden]="ariaHidden() ? 'true' : null"
      [attr.class]="svgClass()"
    >
      <svg:use [attr.href]="spriteHref()" />
    </svg>
  `,
})
export class TerracoIconComponent {
  readonly name = input.required<TerracoIconName>();
  readonly svgClass = input<string>('h-4 w-4 shrink-0');
  readonly strokeWidth = input<number | string | null>(null);
  readonly filled = input<boolean>(false);
  readonly ariaHidden = input<boolean>(true);

  protected readonly viewBox = DEFAULT_VIEW_BOX;

  protected readonly spriteHref = computed(() => `${ICON_SPRITE_PATH}#${this.name()}`);

  protected readonly resolvedFill = computed(() => (this.filled() ? 'currentColor' : 'none'));

  protected readonly resolvedStroke = computed(() => (this.filled() ? 'none' : 'currentColor'));

  protected readonly resolvedStrokeWidth = computed(() => {
    if (this.filled()) {
      return null;
    }
    return this.strokeWidth() ?? DEFAULT_STROKE_WIDTH;
  });
}
