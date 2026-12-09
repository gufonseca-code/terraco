import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  linkedSignal,
  viewChildren,
} from '@angular/core';

export interface M3AccordionItem {
  readonly question: string;
  readonly answer: string;
}

/**
 * Reusable Material 3 Expressive (M3E) connected FAQ accordion.
 * Resets expanded state automatically when `resetKey` changes and supports
 * full keyboard focus cycling (ArrowDown, ArrowUp, Home, End).
 */
@Component({
  selector: 'app-m3-accordion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <div class="terraco-m3-accordion-group">
      @for (item of items(); track item.question; let i = $index) {
        @let isOpen = expandedIndex() === i;
        <div class="terraco-m3-accordion-item" [attr.data-expanded]="isOpen">
          <h3 class="font-sans">
            <button
              #trigger
              type="button"
              [id]="idPrefix() + '-trigger-' + i"
              [attr.aria-expanded]="isOpen"
              [attr.aria-controls]="idPrefix() + '-panel-' + i"
              (click)="toggle(i)"
              (keydown)="onKeydown($event, i)"
              class="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-medium leading-[1.45] text-ink transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-offset-[-2px]"
            >
              <span>{{ item.question }}</span>
              <span aria-hidden="true" class="terraco-m3-accordion-icon">
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.85"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="terraco-m3-accordion-chevron h-4 w-4"
                >
                  <path d="m5.5 7.5 4.5 4.5 4.5-4.5" />
                </svg>
              </span>
            </button>
          </h3>

          <div
            role="region"
            [id]="idPrefix() + '-panel-' + i"
            [attr.aria-labelledby]="idPrefix() + '-trigger-' + i"
            [attr.inert]="isOpen ? null : true"
            class="terraco-m3-accordion-panel"
          >
            <div class="terraco-m3-accordion-body">
              <div class="px-5 pb-5">
                <p
                  class="border-t border-border-subtle/70 pt-3.5 text-[14px] font-normal leading-[1.65] text-ink-muted sm:text-[15px]"
                >
                  {{ item.answer }}
                </p>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class M3AccordionComponent {
  readonly items = input.required<readonly M3AccordionItem[]>();
  readonly idPrefix = input<string>('m3-accordion');
  readonly resetKey = input<string>('');

  readonly expandedIndex = linkedSignal<string, number | null>({
    source: this.resetKey,
    computation: () => null,
  });

  private readonly triggers = viewChildren<ElementRef<HTMLButtonElement>>('trigger');

  toggle(index: number): void {
    this.expandedIndex.update((current) => (current === index ? null : index));
  }

  onKeydown(event: KeyboardEvent, index: number): void {
    const total = this.items().length;
    if (total <= 1) return;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowDown') {
      nextIndex = (index + 1) % total;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (index - 1 + total) % total;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = total - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      this.triggers()[nextIndex]?.nativeElement.focus();
    }
  }
}
