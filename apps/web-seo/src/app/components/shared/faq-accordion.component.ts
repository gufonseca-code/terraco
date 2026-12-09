import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  linkedSignal,
  viewChildren,
} from '@angular/core';
import { TerracoIconComponent } from './terraco-icon.component';

export interface FaqAccordionItem {
  readonly question: string;
  readonly answer: string;
}

/**
 * Shared accessible FAQ accordion with WAI-ARIA disclosure/region semantics,
 * `inert` panel toggling, and ArrowUp/ArrowDown/Home/End keyboard navigation.
 */
@Component({
  selector: 'app-faq-accordion',
  imports: [TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <div class="terraco-m3-accordion-group">
      @for (item of items(); track $index + '-' + item.question; let i = $index) {
        @let isOpen = expandedIndex() === i;
        <div class="terraco-m3-accordion-item" [attr.data-expanded]="isOpen">
          <h3 class="font-sans">
            <button
              #faqTrigger
              type="button"
              [id]="idPrefix() + '-trigger-' + i"
              [attr.aria-expanded]="isOpen"
              [attr.aria-controls]="idPrefix() + '-panel-' + i"
              (click)="toggle(i)"
              (keydown)="onKeydown($event, i, items().length)"
              class="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-medium leading-[1.45] text-ink transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-offset-[-2px]"
            >
              <span>{{ item.question }}</span>
              <span aria-hidden="true" class="terraco-m3-accordion-icon">
                <app-icon name="chevron-down" svgClass="terraco-m3-accordion-chevron h-4 w-4" />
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
export class FaqAccordionComponent {
  readonly items = input.required<readonly FaqAccordionItem[]>();
  readonly idPrefix = input.required<string>();
  readonly resetKey = input<unknown>(undefined);

  readonly expandedIndex = linkedSignal<unknown, number | null>({
    source: this.resetKey,
    computation: () => null,
  });

  private readonly faqTriggers = viewChildren<ElementRef<HTMLButtonElement>>('faqTrigger');

  toggle(index: number): void {
    this.expandedIndex.update((current) => (current === index ? null : index));
  }

  onKeydown(event: KeyboardEvent, index: number, total: number): void {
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
      this.faqTriggers()[nextIndex]?.nativeElement.focus();
    }
  }
}
