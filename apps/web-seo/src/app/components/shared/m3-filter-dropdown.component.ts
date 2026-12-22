import { Listbox, Option } from '@angular/aria/listbox';
import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

export interface M3FilterDropdownOption {
  readonly value: string;
  readonly label: string;
  readonly caption?: string;
  readonly pinned?: boolean;
}

export type M3FilterDropdownTriggerVariant = 'filter' | 'sort';

const DROPDOWN_VIEWPORT_MARGIN_PX = 16;
const DROPDOWN_DESKTOP_BREAKPOINT_PX = 640;
const DEFAULT_DROPDOWN_MIN_WIDTH_PX = 220;

@Component({
  selector: 'app-m3-filter-dropdown',
  imports: [Listbox, Option],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(focusout)': 'onFocusOut($event)',
    '(window:resize)': 'onWindowResize()',
    '(document:keydown.escape)': 'onDocumentEscape()',
  },
  template: `
    <button
      #triggerRef
      type="button"
      (click)="onTriggerClick($event)"
      (keydown)="onTriggerKeydown($event)"
      [attr.aria-expanded]="open()"
      aria-haspopup="listbox"
      [attr.aria-controls]="listboxId()"
      [attr.class]="triggerClass()"
    >
      <span>{{ triggerLabel() }}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        [attr.class]="chevronClass()"
      >
        <path d="m5.5 7.5 4.5 4.5 4.5-4.5" />
      </svg>
    </button>

    @if (open()) {
      <ul
        #listboxRef
        [id]="listboxId()"
        ngListbox
        selectionMode="explicit"
        tabindex="-1"
        [value]="selectedListboxValue()"
        (valueChange)="onListboxValueChange($event)"
        [multi]="false"
        orientation="vertical"
        [attr.aria-label]="listboxAriaLabel()"
        animate.enter="terraco-dropdown-panel-enter"
        animate.leave="terraco-dropdown-panel-leave"
        [class]="computedPanelClass()"
        [style.left.px]="panelLeftPx()"
        [style.right.px]="panelRightPx()"
      >
        @for (option of options(); track option.value) {
          <li
            ngOption
            [value]="option.value"
            [label]="option.label"
            [class]="optionClass(isOptionSelected(option.value), option.pinned)"
          >
            <span class="flex flex-col">
              <span>{{ option.label }}</span>
              @if (option.caption) {
                <span class="text-[11px] font-normal leading-[1.3] text-[#1C1B19]/70">
                  {{ option.caption }}
                </span>
              }
            </span>
            @if (isOptionSelected(option.value)) {
              <span aria-hidden="true" class="shrink-0 font-semibold text-[#F06A36]">✓</span>
            }
          </li>
        }
      </ul>
    }
  `,
})
export class M3FilterDropdownComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly listboxId = input.required<string>();
  readonly listboxAriaLabel = input.required<string>();
  readonly triggerLabel = input.required<string>();
  readonly options = input.required<readonly M3FilterDropdownOption[]>();
  readonly selectedValue = input<string | null>(null);
  readonly active = input<boolean>(false);
  readonly open = input<boolean>(false);
  readonly triggerVariant = input<M3FilterDropdownTriggerVariant>('filter');
  readonly panelClass = input<string>('min-w-[220px]');

  readonly openChange = output<boolean>();
  readonly valueSelected = output<string>();

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');
  private readonly listboxRef = viewChild<ElementRef<HTMLElement>>('listboxRef');

  private readonly panelAlign = signal<'left' | 'right'>('left');
  private readonly panelOffsetPx = signal<number | null>(null);

  protected readonly panelLeftPx = computed<number | null>(() =>
    this.panelAlign() === 'left' ? this.panelOffsetPx() : null,
  );

  protected readonly panelRightPx = computed<number | null>(() =>
    this.panelAlign() === 'right' ? this.panelOffsetPx() : null,
  );

  protected readonly selectedListboxValue = computed<string[]>(() => {
    const selected = this.selectedValue();
    return selected !== null ? [selected] : [];
  });

  protected readonly triggerClass = computed(() => {
    if (this.triggerVariant() === 'sort') {
      return 'terraco-dropdown-trigger inline-flex min-h-[44px] items-center gap-2 rounded-pill border border-control-border bg-elevated px-4 py-1.5 text-[13px] font-medium leading-[1.35] text-ink hover:border-control-border-hover hover:bg-surface/60 cursor-pointer sm:min-h-[38px]';
    }
    const base =
      'terraco-dropdown-trigger inline-flex min-h-[44px] items-center gap-2 rounded-pill px-4 py-1.5 text-[13px] font-medium leading-[1.35] cursor-pointer sm:min-h-[42px]';
    return this.active()
      ? `${base} border border-brand bg-brand text-ink-inverse`
      : `${base} border border-control-border bg-elevated text-ink hover:border-control-border-hover hover:bg-surface/60`;
  });

  protected readonly chevronClass = computed(() => {
    const isHighlighted = this.triggerVariant() === 'filter' && this.active();
    return `terraco-dropdown-chevron h-4 w-4 shrink-0 ${
      isHighlighted ? 'text-ink-inverse' : 'text-[#1C1B19]/75'
    }`;
  });

  protected readonly computedPanelClass = computed(() => {
    const horizontalAnchor =
      this.panelAlign() === 'right' ? 'right-0 left-auto' : 'left-0 right-auto';
    return `origin-top absolute ${horizontalAnchor} top-full z-30 mt-2 ${this.panelClass()} max-w-[calc(100vw-2rem)] rounded-[20px] border border-[#1C1B19]/10 bg-[#FAF8F4] p-1.5 shadow-floating focus-visible:outline-none`;
  });

  constructor() {
    effect(() => {
      const isOpen = this.open();
      untracked(() => {
        if (isOpen) {
          this.updatePanelAlignment();
          this.focusListbox();
        } else {
          this.panelAlign.set('left');
          this.panelOffsetPx.set(null);
        }
      });
    });
  }

  focusTrigger(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.triggerRef()?.nativeElement.focus();
  }

  protected isOptionSelected(value: string): boolean {
    return this.selectedValue() === value;
  }

  protected optionClass(selected: boolean, pinned = false): string {
    const base =
      'terraco-dropdown-option flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-left text-[13px] text-[#1C1B19] transition-[background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#1C1B19] focus-visible:outline-offset-[-2px] motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer sm:min-h-[38px]';
    const divider = pinned
      ? ' relative mb-2 after:pointer-events-none after:absolute after:inset-x-2 after:-bottom-1 after:h-px after:bg-[#1C1B19]/10'
      : '';
    return selected
      ? `${base} bg-[#F3EFE6] font-medium${divider}`
      : `${base} font-normal hover:bg-[#F3EFE6] data-[active=true]:bg-[#F3EFE6]${divider}`;
  }

  protected onTriggerClick(event: Event): void {
    event.stopPropagation();
    this.openChange.emit(!this.open());
  }

  protected onTriggerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    event.preventDefault();
    if (this.open()) {
      this.focusListbox();
      return;
    }
    this.openChange.emit(true);
  }

  protected onListboxValueChange(values: readonly string[]): void {
    const next = values[0];
    if (next !== undefined) {
      this.openChange.emit(false);
      this.valueSelected.emit(next);
      this.focusTrigger();
    }
  }

  protected onDocumentEscape(): void {
    if (!this.open()) {
      return;
    }
    this.openChange.emit(false);
    this.focusTrigger();
  }

  protected onFocusOut(event: FocusEvent): void {
    if (!this.open()) {
      return;
    }
    const nextFocus = event.relatedTarget as Node | null;
    if (nextFocus && this.hostRef.nativeElement.contains(nextFocus)) {
      return;
    }
    this.openChange.emit(false);
  }

  protected onWindowResize(): void {
    if (!this.open()) {
      return;
    }
    this.updatePanelAlignment();
  }

  private getPanelMinWidthPx(): number {
    const match = /min-w-\[(\d+)px\]/.exec(this.panelClass());
    return match ? Number(match[1]) : DEFAULT_DROPDOWN_MIN_WIDTH_PX;
  }

  private updatePanelAlignment(measuredPanelWidth?: number): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.panelAlign.set('left');
      this.panelOffsetPx.set(null);
      return;
    }

    const trigger = this.triggerRef()?.nativeElement;
    if (!trigger) {
      this.panelAlign.set('left');
      this.panelOffsetPx.set(null);
      return;
    }

    const viewportWidth = window.innerWidth;
    const margin = DROPDOWN_VIEWPORT_MARGIN_PX;
    const maxPanelWidth = Math.max(0, viewportWidth - margin * 2);
    const baseWidth = Math.max(this.getPanelMinWidthPx(), measuredPanelWidth ?? 0);
    const panelWidth = Math.min(baseWidth, maxPanelWidth);
    const triggerRect = trigger.getBoundingClientRect();

    const prefersRight =
      this.triggerVariant() === 'sort' && viewportWidth >= DROPDOWN_DESKTOP_BREAKPOINT_PX;
    const fitsLeft = triggerRect.left + panelWidth <= viewportWidth - margin;
    const fitsRight = triggerRect.right - panelWidth >= margin;

    if (prefersRight && fitsRight) {
      this.panelAlign.set('right');
      this.panelOffsetPx.set(null);
      return;
    }

    if (!prefersRight && fitsLeft) {
      this.panelAlign.set('left');
      this.panelOffsetPx.set(null);
      return;
    }

    if (fitsRight) {
      this.panelAlign.set('right');
      this.panelOffsetPx.set(null);
      return;
    }

    if (fitsLeft) {
      this.panelAlign.set('left');
      this.panelOffsetPx.set(null);
      return;
    }

    // Both left-aligned and right-aligned edges would collide with the viewport margin:
    // anchor to the right edge and clamp the right offset so the panel stays inside [margin, viewportWidth - margin].
    this.panelAlign.set('right');
    const desiredRightEdge = Math.min(viewportWidth - margin, margin + panelWidth);
    const clampedRightOffset = Math.round(triggerRect.right - desiredRightEdge);
    this.panelOffsetPx.set(clampedRightOffset);
  }

  private focusListbox(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    afterNextRender(
      () => {
        if (!this.open()) {
          return;
        }
        const listbox = this.listboxRef()?.nativeElement;
        if (!listbox) {
          return;
        }
        const measuredWidth = listbox.getBoundingClientRect().width;
        if (measuredWidth > this.getPanelMinWidthPx()) {
          this.updatePanelAlignment(measuredWidth);
        }
        const selectedOption =
          listbox.querySelector<HTMLElement>('[aria-selected="true"]') ??
          listbox.querySelector<HTMLElement>('[role="option"]');
        (selectedOption ?? listbox).focus();
      },
      { injector: this.injector },
    );
  }
}
