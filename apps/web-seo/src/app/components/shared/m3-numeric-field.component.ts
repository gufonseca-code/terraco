import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-m3-numeric-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  styles: `
    .terraco-m3-numeric-frame:has(> input:focus-visible) {
      outline: var(--focus-ring-width) solid var(--focus-ring-color);
      outline-offset: var(--focus-ring-offset);
    }

    .terraco-m3-numeric-input:focus,
    .terraco-m3-numeric-input:focus-visible {
      outline: none;
    }
  `,
  templateUrl: './m3-numeric-field.component.html',
})
export class M3NumericFieldComponent {
  readonly inputId = input.required<string>();
  readonly value = input.required<string>();
  readonly inputMode = input<'numeric' | 'decimal'>('numeric');
  readonly prefix = input<string | null>(null);
  readonly suffix = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly testId = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly disabled = input<boolean>(false);
  readonly invalid = input<boolean>(false);
  readonly supportingText = input<string | null>(null);
  readonly fieldClass = input<string>('');

  readonly fieldFocus = output<FocusEvent>();
  readonly fieldInput = output<Event>();
  readonly fieldCommit = output<Event>();

  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  readonly supportingTextId = computed(() => `${this.inputId()}-supporting`);

  readonly resolvedAriaDescribedBy = computed(() => {
    const ids: string[] = [];
    if (this.supportingText()) {
      ids.push(this.supportingTextId());
    }
    const external = this.describedBy()?.trim();
    if (external) {
      ids.push(external);
    }
    return ids.length > 0 ? ids.join(' ') : null;
  });

  readonly frameClass = computed(() => {
    const base =
      'terraco-m3-numeric-frame flex h-11 min-h-[44px] w-full items-center gap-1.5 rounded-sm transition-colors motion-reduce:transition-none';
    const custom = this.fieldClass().trim();
    const state = this.disabled()
      ? 'cursor-not-allowed border border-border-control bg-surface-container-low/60 px-3 text-ink-muted'
      : this.invalid()
        ? 'border-2 border-error-fg bg-surface-container-lowest px-[11px] focus-within:border-error-fg'
        : 'border border-border-control bg-surface-container-lowest px-3 hover:border-ink-muted focus-within:border-2 focus-within:border-border-control-focus focus-within:px-[11px]';

    return custom ? `${base} ${state} ${custom}` : `${base} ${state}`;
  });

  onFrameMouseDown(event: MouseEvent): void {
    if (this.disabled()) return;
    const inputEl = this.inputRef()?.nativeElement;
    if (inputEl && event.target !== inputEl) {
      event.preventDefault();
      inputEl.focus();
    }
  }

  onFocus(event: FocusEvent): void {
    this.fieldFocus.emit(event);
  }

  onInput(event: Event): void {
    this.fieldInput.emit(event);
  }

  onCommit(event: Event): void {
    this.fieldCommit.emit(event);
  }
}
