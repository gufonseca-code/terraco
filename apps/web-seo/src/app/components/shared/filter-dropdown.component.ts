import { Listbox, Option } from '@angular/aria/listbox';
import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { restoreFocus } from './dialog.utils';
import { M3ButtonDirective, M3OptionDirective } from './m3-tactile.directives';
import { OutsideClickDirective } from './outside-click.directive';
import { TerracoIconComponent } from './terraco-icon.component';

const VIEWPORT_GUTTER_PX = 16;

export interface FilterDropdownOption {
  readonly value: string;
  readonly label: string;
}

@Component({
  selector: 'app-filter-dropdown',
  imports: [Listbox, Option, M3ButtonDirective, M3OptionDirective, TerracoIconComponent],
  hostDirectives: [OutsideClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:keydown.escape)': 'onDocumentEscape()',
    '(window:resize)': 'onWindowResize()',
    '(focusout)': 'onHostFocusOut($event)',
  },
  templateUrl: './filter-dropdown.component.html',
})
export class FilterDropdownComponent {
  private readonly document = inject(DOCUMENT);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly outsideClick = inject(OutsideClickDirective);

  readonly listboxId = input.required<string>();
  readonly ariaLabel = input.required<string>();
  readonly triggerLabel = input.required<string>();
  readonly active = input<boolean>(false);
  readonly options = input.required<readonly FilterDropdownOption[]>();
  readonly selectedValue = input.required<string>();
  readonly align = input<'start' | 'end'>('start');
  readonly open = model<boolean>(false);

  readonly opened = output<void>();
  readonly optionSelected = output<string>();

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');
  private readonly listboxRef = viewChild<ElementRef<HTMLElement>>('listboxRef');
  private readonly pendingListboxFocus = signal<boolean>(false);
  readonly horizontalShiftPx = signal<number>(0);
  private wasOpen = false;

  readonly listboxValue = computed<string[]>(() => [this.selectedValue()]);

  constructor() {
    this.outsideClick.appOutsideClick.subscribe(() => {
      if (!this.open()) {
        return;
      }
      this.open.set(false);
      this.pendingListboxFocus.set(false);
    });

    afterRenderEffect(() => {
      const isOpen = this.open();
      if (!isOpen) {
        this.wasOpen = false;
        if (this.horizontalShiftPx() !== 0) {
          this.horizontalShiftPx.set(0);
        }
        return;
      }

      const listbox = this.listboxRef()?.nativeElement;
      if (!listbox) {
        return;
      }

      if (!this.wasOpen) {
        this.wasOpen = true;
        this.clampHorizontalPlacement(listbox);
      }

      if (!this.pendingListboxFocus()) {
        return;
      }
      this.pendingListboxFocus.set(false);
      const selectedOption =
        listbox.querySelector<HTMLElement>('[aria-selected="true"]') ??
        listbox.querySelector<HTMLElement>('[role="option"]');
      (selectedOption ?? listbox).focus();
    });
  }

  onWindowResize(): void {
    if (!this.open()) {
      return;
    }
    const listbox = this.listboxRef()?.nativeElement;
    if (listbox) {
      this.clampHorizontalPlacement(listbox);
    }
  }

  private clampHorizontalPlacement(listbox: HTMLElement): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const win = this.document.defaultView;
    if (!win || win.innerWidth <= 0) {
      return;
    }
    const rect = listbox.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const maxRight = win.innerWidth - VIEWPORT_GUTTER_PX;
    let delta = 0;
    if (rect.right > maxRight) {
      delta = maxRight - rect.right;
      if (rect.left + delta < VIEWPORT_GUTTER_PX) {
        delta = VIEWPORT_GUTTER_PX - rect.left;
      }
    } else if (rect.left < VIEWPORT_GUTTER_PX) {
      delta = VIEWPORT_GUTTER_PX - rect.left;
      if (rect.right + delta > maxRight) {
        delta = maxRight - rect.right;
      }
    }
    if (delta !== 0) {
      this.horizontalShiftPx.update((current) => Math.round(current + delta));
    }
  }

  chevronClass(): string {
    return `terraco-dropdown-chevron h-4 w-4 shrink-0 ${
      this.active() ? 'text-ink-inverse' : 'text-ink/75'
    }`;
  }

  isOptionSelected(value: string): boolean {
    return this.selectedValue().trim().toLowerCase() === value.trim().toLowerCase();
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    const next = !this.open();
    if (next) {
      this.opened.emit();
    }
    this.open.set(next);
    if (next && this.isKeyboardActivation(event)) {
      this.requestListboxFocus();
    } else if (!next) {
      this.pendingListboxFocus.set(false);
    }
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.opened.emit();
      this.open.set(true);
      this.requestListboxFocus();
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const next = !this.open();
      if (next) {
        this.opened.emit();
      }
      this.open.set(next);
      if (next) {
        this.requestListboxFocus();
      } else {
        this.pendingListboxFocus.set(false);
      }
    }
  }

  onListboxChange(values: readonly string[]): void {
    const next = values[0];
    this.open.set(false);
    this.pendingListboxFocus.set(false);
    if (next) {
      this.optionSelected.emit(next);
    }
    this.focusTrigger();
  }

  onDocumentEscape(): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    this.pendingListboxFocus.set(false);
    this.focusTrigger();
  }

  onHostFocusOut(event: FocusEvent): void {
    if (!this.open()) {
      return;
    }
    const host = this.hostRef.nativeElement;
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && host.contains(nextTarget)) {
      return;
    }
    if (nextTarget === null) {
      queueMicrotask(() => {
        if (!this.open()) {
          return;
        }
        const activeElement = this.document.activeElement;
        if (activeElement instanceof Node && host.contains(activeElement)) {
          return;
        }
        this.open.set(false);
        this.pendingListboxFocus.set(false);
      });
      return;
    }
    this.open.set(false);
    this.pendingListboxFocus.set(false);
  }

  focusTrigger(): void {
    if (isPlatformBrowser(this.platformId)) {
      restoreFocus(this.triggerRef()?.nativeElement);
    }
  }

  private isKeyboardActivation(event: Event): boolean {
    return !(event instanceof MouseEvent) || event.detail === 0;
  }

  private requestListboxFocus(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.pendingListboxFocus.set(true);
  }
}
