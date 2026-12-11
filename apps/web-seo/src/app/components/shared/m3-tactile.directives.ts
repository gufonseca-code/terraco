import { Directive, computed, input } from '@angular/core';

export type M3ChipTone = 'light' | 'canvas' | 'dark' | 'brand' | 'nav';
export type M3ButtonTone = 'light' | 'canvas' | 'dark';
export type M3ButtonVariant =
  'primary' | 'moss' | 'ink' | 'tonal' | 'outline' | 'ghost' | 'icon' | 'inverse' | 'dropdown';
export type M3GroupLayout = 'flex' | 'grid' | 'stack-sm';
export type M3MediaTileCursor = 'pointer' | 'zoom-in';

const CHIP_TONE_CLASSES: Record<
  M3ChipTone,
  { readonly active: string; readonly inactive: string }
> = {
  light: {
    active: 'border border-transparent bg-ink text-ink-inverse font-medium shadow-chip',
    inactive:
      'border border-border-control bg-surface-container text-ink font-normal hover:border-ink-muted hover:bg-surface-container-high',
  },
  canvas: {
    active: 'border border-transparent bg-ink text-ink-inverse font-medium shadow-chip',
    inactive:
      'border border-border-control bg-surface-container-low text-ink font-normal hover:border-ink-muted hover:bg-surface-container-lowest',
  },
  dark: {
    active: 'border border-transparent bg-surface-container text-ink font-medium shadow-chip',
    inactive:
      'border border-transparent bg-white/[0.08] text-ink-inverse/85 font-normal hover:bg-white/[0.14] hover:text-ink-inverse',
  },
  brand: {
    active: 'border border-brand/35 bg-brand-soft text-brand font-medium',
    inactive:
      'border border-border-control bg-surface/80 text-ink font-medium hover:border-ink-muted hover:bg-surface',
  },
  nav: {
    active: 'bg-ink font-medium text-ink-inverse shadow-chip',
    inactive: 'bg-transparent font-normal text-ink-muted hover:bg-surface/60 hover:text-ink',
  },
};

/**
 * Reusable Material 3 Expressive (M3E) selection/filter chip directive.
 * Applies pill-to-squircle shape morphing, spring scale feedback, and AA contrast tones.
 */
@Directive({
  selector: '[appM3Chip]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3ChipDirective {
  readonly active = input<boolean>(false);
  readonly tone = input<M3ChipTone>('light');

  protected readonly hostClasses = computed(() => {
    const palette = CHIP_TONE_CLASSES[this.tone()];
    const stateClasses = this.active()
      ? `terraco-m3-chip--active ${palette.active}`
      : palette.inactive;
    return `terraco-m3-chip cursor-pointer ${stateClasses}`;
  });
}

/**
 * Reusable Material 3 Expressive (M3E) tab and section-nav indicator directive.
 * Renders an underline active indicator at scale 1.0 without chip scaling.
 */
@Directive({
  selector: '[appM3Tab]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3TabDirective {
  readonly active = input<boolean>(false);

  protected readonly hostClasses = computed(() =>
    this.active()
      ? 'terraco-m3-tab terraco-m3-tab--active cursor-pointer font-medium text-ink'
      : 'terraco-m3-tab cursor-pointer font-normal text-ink-muted hover:text-ink',
  );
}

/**
 * Reusable Material 3 Expressive (M3E) connected button group container directive.
 * Applies pill outer caps, 3px inner seams, and responsive flex or grid layout.
 */
@Directive({
  selector: '[appM3Group]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3GroupDirective {
  readonly layout = input<M3GroupLayout>('flex');

  protected readonly hostClasses = computed(() => {
    const layout = this.layout();
    if (layout === 'grid') return 'terraco-m3-group-grid';
    if (layout === 'stack-sm') return 'terraco-m3-group-stack-sm';
    return 'terraco-m3-group';
  });
}

/**
 * Reusable Material 3 Expressive (M3E) connected button group item directive.
 * Applies 8px inner corners, full-pill active morphing, and AA contrast tones.
 */
@Directive({
  selector: '[appM3GroupItem]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3GroupItemDirective {
  readonly active = input<boolean>(false);
  readonly tone = input<M3ChipTone>('canvas');

  protected readonly hostClasses = computed(() => {
    const palette = CHIP_TONE_CLASSES[this.tone()];
    const stateClasses = this.active()
      ? `terraco-m3-group-item--active ${palette.active}`
      : palette.inactive;
    return `terraco-m3-group-item cursor-pointer disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-container-low/60 disabled:text-ink-muted disabled:opacity-60 disabled:hover:border-border-subtle disabled:hover:bg-surface-container-low/60 ${stateClasses}`;
  });
}

const BUTTON_VARIANT_CLASSES: Record<Exclude<M3ButtonVariant, 'dropdown'>, string> = {
  primary:
    'terraco-btn cursor-pointer disabled:cursor-not-allowed bg-action text-white font-medium hover:bg-action-hover',
  moss: 'terraco-btn terraco-btn-moss cursor-pointer disabled:cursor-not-allowed bg-brand text-ink-inverse font-medium hover:bg-brand-hover',
  ink: 'terraco-btn cursor-pointer disabled:cursor-not-allowed bg-ink text-ink-inverse font-medium hover:bg-ink/90',
  tonal:
    'terraco-m3-tonal-btn cursor-pointer disabled:cursor-not-allowed border border-border-control bg-surface-container text-ink font-medium hover:border-ink-muted hover:bg-surface-container-high',
  outline:
    'terraco-m3-tonal-btn cursor-pointer disabled:cursor-not-allowed border border-border-strong/70 bg-surface/80 text-ink font-medium hover:bg-surface',
  ghost:
    'terraco-btn cursor-pointer disabled:cursor-not-allowed font-medium text-ink-muted hover:bg-surface hover:text-ink',
  icon: 'terraco-m3-icon-btn cursor-pointer disabled:cursor-not-allowed',
  inverse: 'terraco-btn cursor-pointer disabled:cursor-not-allowed',
};

const CANVAS_BUTTON_VARIANT_CLASSES: Partial<Record<Exclude<M3ButtonVariant, 'dropdown'>, string>> =
  {
    tonal:
      'terraco-m3-tonal-btn cursor-pointer disabled:cursor-not-allowed border border-border-control bg-surface-container-low text-ink font-medium hover:border-ink-muted hover:bg-surface-container-lowest',
  };

const DARK_BUTTON_VARIANT_CLASSES: Partial<Record<Exclude<M3ButtonVariant, 'dropdown'>, string>> = {
  tonal:
    'terraco-m3-tonal-btn cursor-pointer disabled:cursor-not-allowed border border-ink-inverse/35 bg-white/[0.10] text-ink-inverse font-medium hover:border-ink-inverse/55 hover:bg-white/[0.16]',
  outline:
    'terraco-m3-tonal-btn cursor-pointer disabled:cursor-not-allowed border border-ink-inverse/40 bg-transparent text-ink-inverse/90 font-medium hover:border-ink-inverse/65 hover:bg-ink-inverse/10 hover:text-ink-inverse',
  ghost:
    'terraco-btn cursor-pointer disabled:cursor-not-allowed font-medium text-ink-inverse/85 hover:bg-ink-inverse/10 hover:text-ink-inverse',
};

/**
 * Reusable Material 3 Expressive (M3E) action button directive.
 * Centralizes primary Terracota, moss, ink, tonal, outline, ghost, icon, inverse, and dropdown trigger physics.
 */
@Directive({
  selector: '[appM3Button]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3ButtonDirective {
  readonly variant = input<M3ButtonVariant>('primary');
  readonly tone = input<M3ButtonTone>('light');
  readonly active = input<boolean>(false);

  protected readonly hostClasses = computed(() => {
    const variant = this.variant();
    if (variant === 'dropdown') {
      return this.active()
        ? 'terraco-dropdown-trigger cursor-pointer disabled:cursor-not-allowed border border-brand bg-brand font-medium text-ink-inverse'
        : 'terraco-dropdown-trigger cursor-pointer disabled:cursor-not-allowed border border-border-subtle bg-elevated font-medium text-ink hover:border-ink/25 hover:bg-surface/60';
    }
    if (variant === 'ghost' && this.active()) {
      return 'terraco-m3-tonal-btn cursor-pointer disabled:cursor-not-allowed bg-action-soft font-medium text-action ring-1 ring-inset ring-action/35 hover:bg-action-soft';
    }
    if (variant === 'outline' && this.active()) {
      return 'terraco-m3-tonal-btn cursor-pointer disabled:cursor-not-allowed border border-ink-muted bg-surface-container text-ink font-medium hover:bg-surface-container-high';
    }
    if (this.tone() === 'canvas') {
      return CANVAS_BUTTON_VARIANT_CLASSES[variant] ?? BUTTON_VARIANT_CLASSES[variant];
    }
    if (this.tone() === 'dark') {
      return DARK_BUTTON_VARIANT_CLASSES[variant] ?? BUTTON_VARIANT_CLASSES[variant];
    }
    return BUTTON_VARIANT_CLASSES[variant];
  });
}

/**
 * Reusable Material 3 Expressive (M3E) listbox/suggestion option directive.
 * Applies spring scale press feedback, shape compression, and active/hover tonal states.
 */
@Directive({
  selector: '[appM3Option]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3OptionDirective {
  readonly active = input<boolean>(false);

  protected readonly hostClasses = computed(() =>
    this.active()
      ? 'terraco-dropdown-option cursor-pointer border-2 border-brand bg-surface-container font-medium text-ink hover:bg-surface-container-high'
      : 'terraco-dropdown-option cursor-pointer border-2 border-transparent font-normal text-ink hover:bg-surface-container-high data-[active=true]:border-brand data-[active=true]:bg-surface-container-high',
  );
}

/**
 * Reusable Material 3 Expressive (M3E) interactive media tile directive.
 * Applies spring scale press feedback to launch gallery and hero photo triggers.
 */
@Directive({
  selector: '[appM3MediaTile]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3MediaTileDirective {
  readonly cursor = input<M3MediaTileCursor>('pointer');

  protected readonly hostClasses = computed(() =>
    this.cursor() === 'zoom-in'
      ? 'terraco-m3-media-tile cursor-zoom-in'
      : 'terraco-m3-media-tile cursor-pointer',
  );
}

/**
 * Reusable Material 3 Expressive (M3E) accordion trigger directive.
 * Applies tactile press scale and tonal transition physics to FAQ disclosure triggers.
 */
@Directive({
  selector: '[appM3AccordionTrigger]',
  host: {
    class: 'terraco-m3-accordion-trigger cursor-pointer',
  },
})
export class M3AccordionTriggerDirective {}
