import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type TerracoIconName =
  | 'arrow-right'
  | 'arrow-down'
  | 'arrow-up-right'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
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

interface IconDefinition {
  readonly viewBox: string;
  readonly paths: readonly string[];
  readonly defaultFill: 'none' | 'currentColor';
  readonly defaultStroke: 'currentColor' | 'none';
  readonly defaultStrokeWidth: number;
}

const ICON_REGISTRY: Record<TerracoIconName, IconDefinition> = {
  'arrow-right': {
    viewBox: '0 0 24 24',
    paths: ['M5 12h14', 'm12 5 7 7-7 7'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  'arrow-down': {
    viewBox: '0 0 24 24',
    paths: ['M12 5v14', 'm19 12-7 7-7-7'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  'arrow-up-right': {
    viewBox: '0 0 24 24',
    paths: ['M7 7h10v10', 'M7 17 17 7'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  'chevron-down': {
    viewBox: '0 0 24 24',
    paths: ['m6 9 6 6 6-6'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  'chevron-left': {
    viewBox: '0 0 24 24',
    paths: ['m15 18-6-6 6-6'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  'chevron-right': {
    viewBox: '0 0 24 24',
    paths: ['m9 18 6-6-6-6'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  close: {
    viewBox: '0 0 24 24',
    paths: ['M18 6 6 18', 'm6 6 12 12'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  check: {
    viewBox: '0 0 24 24',
    paths: ['M20 6 9 17l-5-5'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  heart: {
    viewBox: '0 0 24 24',
    paths: [
      'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  search: {
    viewBox: '0 0 24 24',
    paths: ['M18.5 11a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z', 'm20 20-3.8-3.8'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  'map-pin': {
    viewBox: '0 0 24 24',
    paths: [
      'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0',
      'M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  gallery: {
    viewBox: '0 0 24 24',
    paths: [
      'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z',
      'M10.5 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
      'm21 15-4.5-4.5L7 20',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  expand: {
    viewBox: '0 0 24 24',
    paths: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  download: {
    viewBox: '0 0 24 24',
    paths: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5', 'M12 15V3'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  minus: {
    viewBox: '0 0 24 24',
    paths: ['M5 12h14'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  plus: {
    viewBox: '0 0 24 24',
    paths: ['M12 5v14', 'M5 12h14'],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  refresh: {
    viewBox: '0 0 24 24',
    paths: [
      'M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8',
      'M3 3v5h5',
      'M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16',
      'M16 16h5v5',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  calendar: {
    viewBox: '0 0 24 24',
    paths: [
      'M8 2v4',
      'M16 2v4',
      'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
      'M3 10h18',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  share: {
    viewBox: '0 0 24 24',
    paths: [
      'M21 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
      'M9 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
      'M21 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
      'M8.59 13.51 15.42 17.49',
      'M15.41 6.51 8.59 10.49',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  sliders: {
    viewBox: '0 0 24 24',
    paths: [
      'M4 21v-7',
      'M4 10V3',
      'M12 21v-9',
      'M12 8V3',
      'M20 21v-5',
      'M20 12V3',
      'M1 14h6',
      'M9 8h6',
      'M17 16h6',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  video: {
    viewBox: '0 0 24 24',
    paths: [
      'm16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5',
      'M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
  },
  whatsapp: {
    viewBox: '0 0 24 24',
    paths: [
      'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z',
    ],
    defaultFill: 'none',
    defaultStroke: 'currentColor',
    defaultStrokeWidth: 1.75,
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
