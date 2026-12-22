import {
  Directive,
  ElementRef,
  computed,
  contentChildren,
  forwardRef,
  inject,
  input,
} from '@angular/core';

export type M3ChipTone = 'light' | 'canvas' | 'dark' | 'brand' | 'nav';
export type M3ConnectedTone = 'light' | 'canvas' | 'dark';
export type M3ButtonVariant = 'primary' | 'neutral' | 'tonal' | 'outline' | 'icon';

const CHIP_TONE_CLASSES: Record<
  M3ChipTone,
  { readonly active: string; readonly inactive: string }
> = {
  light: {
    active: 'border border-transparent bg-[#1C1B19] text-[#FAF8F4] font-medium shadow-chip',
    inactive:
      'border border-transparent bg-[#F3EFE6] text-[#1C1B19] font-normal hover:bg-[#EAE3D5]',
  },
  canvas: {
    active: 'border border-transparent bg-[#1C1B19] text-[#FAF8F4] font-medium shadow-chip',
    inactive: 'border border-transparent bg-canvas text-[#1C1B19] font-normal hover:bg-elevated',
  },
  dark: {
    active: 'border border-transparent bg-[#F3EFE6] text-[#1C1B19] font-semibold shadow-chip',
    inactive:
      'border border-transparent bg-white/[0.08] text-[#FAF8F4]/85 font-normal hover:bg-white/[0.14] hover:text-[#FAF8F4]',
  },
  brand: {
    active: 'border border-brand/35 bg-[#E5F2EC] text-[#1F6F50] font-medium',
    inactive:
      'border border-border-subtle bg-surface/80 text-ink font-medium hover:border-border-strong hover:bg-surface',
  },
  nav: {
    active: 'bg-surface font-medium text-ink shadow-chip',
    inactive: 'bg-transparent font-normal text-ink-muted hover:bg-surface/60 hover:text-ink',
  },
};

const CONNECTED_TONE_CLASSES: Record<
  M3ConnectedTone,
  { readonly active: string; readonly inactive: string }
> = {
  light: CHIP_TONE_CLASSES.light,
  canvas: CHIP_TONE_CLASSES.canvas,
  dark: CHIP_TONE_CLASSES.dark,
};

/**
 * Reusable Material 3 Expressive (M3E) selection/filter chip directive.
 * Applies pill-to-squircle shape morphing and AA contrast tones.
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
 * Material 3 Expressive (M3E) connected button group container.
 * Joins mutually exclusive single-select segments with 3px gaps and outer pill corners.
 */
@Directive({
  selector: '[appM3ConnectedGroup]',
  host: {
    role: 'group',
    class: 'terraco-m3-connected-group',
  },
})
export class M3ConnectedGroupDirective {
  readonly tone = input<M3ConnectedTone>('light');
}

/**
 * Segment button inside an `appM3ConnectedGroup`.
 * Manages `aria-pressed`, pill corner morphing when active, and AA contrast tones.
 */
@Directive({
  selector: '[appM3ConnectedGroupItem]',
  host: {
    '[class]': 'hostClasses()',
    '[attr.aria-pressed]': 'active()',
  },
})
export class M3ConnectedGroupItemDirective {
  private readonly parentGroup = inject(M3ConnectedGroupDirective, { optional: true });

  readonly active = input<boolean>(false);
  readonly tone = input<M3ConnectedTone | undefined>(undefined);

  protected readonly resolvedTone = computed<M3ConnectedTone>(
    () => this.tone() ?? this.parentGroup?.tone() ?? 'light',
  );

  protected readonly hostClasses = computed(() => {
    const palette = CONNECTED_TONE_CLASSES[this.resolvedTone()];
    const stateClasses = this.active()
      ? `terraco-m3-connected-item--active ${palette.active}`
      : palette.inactive;
    return `terraco-m3-connected-item cursor-pointer ${stateClasses}`;
  });
}

/**
 * Material 3 Expressive (M3E) ARIA tablist container with connected-group geometry
 * and keyboard navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End`) with wrap-around.
 */
@Directive({
  selector: '[appM3Tablist]',
  host: {
    role: 'tablist',
    class: 'terraco-m3-connected-group',
    '(keydown)': 'onKeydown($event)',
  },
})
export class M3TablistDirective {
  readonly tone = input<M3ConnectedTone>('light');
  readonly tabs = contentChildren<M3TabDirective>(forwardRef(() => M3TabDirective));

  protected onKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    const enabledTabs = this.tabs().filter((tab) => !tab.isDisabled());
    if (enabledTabs.length === 0) {
      return;
    }

    const target = event.target as Node | null;
    let currentIndex = enabledTabs.findIndex((tab) => target !== null && tab.containsNode(target));
    if (currentIndex === -1) {
      currentIndex = enabledTabs.findIndex((tab) => tab.selected());
    }
    if (currentIndex === -1) {
      currentIndex = 0;
    }

    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % enabledTabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + enabledTabs.length) % enabledTabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = enabledTabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    enabledTabs[nextIndex]?.focusAndActivate();
  }
}

/**
 * Tab button inside an `appM3Tablist`.
 * Manages `role="tab"`, `aria-selected`, `aria-controls`, roving `tabindex`, and connected styling.
 */
@Directive({
  selector: '[appM3Tab]',
  host: {
    role: 'tab',
    '[class]': 'hostClasses()',
    '[attr.aria-selected]': 'selected()',
    '[attr.aria-controls]': 'controls()',
    '[attr.tabindex]': 'tabIndex()',
  },
})
export class M3TabDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly tablist = inject(M3TablistDirective, { optional: true });

  readonly selected = input<boolean>(false);
  readonly controls = input<string | null>(null);
  readonly tone = input<M3ConnectedTone | undefined>(undefined);

  protected readonly resolvedTone = computed<M3ConnectedTone>(
    () => this.tone() ?? this.tablist?.tone() ?? 'light',
  );

  protected readonly tabIndex = computed<number>(() => {
    if (this.selected()) {
      return 0;
    }
    if (!this.tablist) {
      return -1;
    }
    const allTabs = this.tablist.tabs();
    const hasAnySelected = allTabs.some((tab) => tab.selected());
    if (!hasAnySelected) {
      const firstEnabled = allTabs.find((tab) => !tab.isDisabled());
      if (firstEnabled === this) {
        return 0;
      }
    }
    return -1;
  });

  protected readonly hostClasses = computed(() => {
    const palette = CONNECTED_TONE_CLASSES[this.resolvedTone()];
    const stateClasses = this.selected()
      ? `terraco-m3-connected-item--active ${palette.active}`
      : palette.inactive;
    return `terraco-m3-connected-item cursor-pointer ${stateClasses}`;
  });

  isDisabled(): boolean {
    const el = this.elementRef.nativeElement;
    return (
      (el as HTMLButtonElement).disabled === true ||
      el.hasAttribute('disabled') ||
      el.getAttribute('aria-disabled') === 'true'
    );
  }

  containsNode(node: Node): boolean {
    return this.elementRef.nativeElement.contains(node);
  }

  focusAndActivate(): void {
    const el = this.elementRef.nativeElement;
    el.focus();
    el.click();
  }
}

const BUTTON_VARIANT_CLASSES: Record<M3ButtonVariant, string> = {
  primary: 'terraco-btn cursor-pointer bg-action text-white font-medium hover:bg-action-hover',
  neutral:
    'terraco-btn cursor-pointer bg-ink text-ink-inverse font-medium hover:bg-[#11100F] focus-visible:outline-focus-light',
  tonal:
    'terraco-m3-tonal-btn cursor-pointer bg-[#F3EFE6] text-[#1C1B19] font-medium hover:bg-[#EAE3D5]',
  outline:
    'terraco-m3-tonal-btn cursor-pointer border border-control-border bg-surface text-ink font-medium hover:border-control-border-hover hover:bg-elevated',
  icon: 'terraco-m3-icon-btn cursor-pointer',
};

/**
 * Reusable Material 3 Expressive (M3E) action button directive.
 * Centralizes primary Terracota, neutral dark-graphite, tonal, outline, and icon button tactile physics.
 */
@Directive({
  selector: '[appM3Button]',
  host: {
    '[class]': 'hostClasses()',
  },
})
export class M3ButtonDirective {
  readonly variant = input<M3ButtonVariant>('primary');

  protected readonly hostClasses = computed(() => BUTTON_VARIANT_CLASSES[this.variant()]);
}
