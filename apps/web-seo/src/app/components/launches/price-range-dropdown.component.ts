import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  inject,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { restoreFocus } from '../shared/dialog.utils';
import { type FilterDropdownOption } from '../shared/filter-dropdown.component';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { OutsideClickDirective } from '../shared/outside-click.directive';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

@Component({
  selector: 'app-price-range-dropdown',
  imports: [M3ButtonDirective, M3ChipDirective, TerracoIconComponent],
  hostDirectives: [OutsideClickDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:keydown.escape)': 'onDocumentEscape()',
  },
  templateUrl: './price-range-dropdown.component.html',
})
export class PriceRangeDropdownComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly outsideClick = inject(OutsideClickDirective);

  readonly panelId = input<string>('preco-filter-panel');
  readonly triggerLabel = input.required<string>();
  readonly active = input<boolean>(false);
  readonly minOptions = input.required<readonly FilterDropdownOption[]>();
  readonly maxOptions = input.required<readonly FilterDropdownOption[]>();
  readonly selectedMinValue = input<string>('todos');
  readonly selectedMaxValue = input<string>('todos');
  readonly open = model<boolean>(false);

  readonly opened = output<void>();
  readonly minPriceSelected = output<string>();
  readonly maxPriceSelected = output<string>();
  readonly clearRequested = output<void>();

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');

  constructor() {
    this.outsideClick.appOutsideClick.subscribe(() => {
      if (this.open()) {
        this.open.set(false);
      }
    });
  }

  chevronClass(): string {
    return `terraco-dropdown-chevron h-4 w-4 shrink-0 ${
      this.active() ? 'text-ink-inverse' : 'text-ink/75'
    }`;
  }

  isOptionSelected(selected: string, value: string): boolean {
    return selected.trim().toLowerCase() === value.trim().toLowerCase();
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    const next = !this.open();
    if (next) {
      this.opened.emit();
    }
    this.open.set(next);
  }

  onDocumentEscape(): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    this.focusTrigger();
  }

  focusTrigger(): void {
    if (isPlatformBrowser(this.platformId)) {
      restoreFocus(this.triggerRef()?.nativeElement);
    }
  }
}
