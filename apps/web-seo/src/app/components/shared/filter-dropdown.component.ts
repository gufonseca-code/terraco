import { Listbox, Option } from '@angular/aria/listbox';
import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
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
import { TerracoIconComponent } from './terraco-icon.component';

export interface FilterDropdownOption {
  readonly value: string;
  readonly label: string;
}

@Component({
  selector: 'app-filter-dropdown',
  imports: [Listbox, Option, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onDocumentEscape()',
  },
  templateUrl: './filter-dropdown.component.html',
})
export class FilterDropdownComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly listboxId = input.required<string>();
  readonly ariaLabel = input.required<string>();
  readonly triggerLabel = input.required<string>();
  readonly active = input<boolean>(false);
  readonly options = input.required<readonly FilterDropdownOption[]>();
  readonly selectedValue = input.required<string>();
  readonly open = model<boolean>(false);

  readonly opened = output<void>();
  readonly optionSelected = output<string>();

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');
  private readonly listboxRef = viewChild<ElementRef<HTMLElement>>('listboxRef');
  private readonly pendingListboxFocus = signal<boolean>(false);

  readonly listboxValue = computed<string[]>(() => [this.selectedValue()]);

  constructor() {
    afterRenderEffect(() => {
      if (!this.pendingListboxFocus()) {
        return;
      }
      const listbox = this.listboxRef()?.nativeElement;
      if (!listbox) {
        return;
      }
      this.pendingListboxFocus.set(false);
      const selectedOption =
        listbox.querySelector<HTMLElement>('[aria-selected="true"]') ??
        listbox.querySelector<HTMLElement>('[role="option"]');
      (selectedOption ?? listbox).focus();
    });
  }

  dropdownTriggerClass(): string {
    const base =
      'terraco-btn terraco-dropdown-trigger type-ui-meta inline-flex min-h-[44px] items-center gap-2 rounded-pill px-4 py-1.5 font-medium cursor-pointer sm:min-h-[42px]';
    return this.active()
      ? `${base} border border-brand bg-brand text-ink-inverse`
      : `${base} border border-border-subtle bg-elevated text-ink hover:border-ink/25 hover:bg-surface/60`;
  }

  dropdownOptionClass(selected: boolean): string {
    const base =
      'terraco-dropdown-option type-ui-meta flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-left text-ink transition-[background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-[-2px] motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer sm:min-h-[38px]';
    return selected
      ? `${base} bg-surface-container font-medium hover:bg-surface-container-high`
      : `${base} font-normal hover:bg-surface-container-high data-[active=true]:bg-surface-container-high`;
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

  onDocumentClick(event: Event): void {
    if (!this.open()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !this.hostRef.nativeElement.contains(target)) {
      this.open.set(false);
      this.pendingListboxFocus.set(false);
    }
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
