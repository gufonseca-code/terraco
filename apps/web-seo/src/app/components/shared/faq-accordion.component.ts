import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  linkedSignal,
  viewChildren,
} from '@angular/core';

export interface FaqAccordionItem {
  readonly question: string;
  readonly answer: string;
}

@Component({
  selector: 'app-faq-accordion',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="terraco-m3-accordion-group mt-6 sm:mt-8">
      @for (faq of items(); track faq.question; let i = $index) {
        @let isOpen = expandedFaqIndex() === i;
        <div class="terraco-m3-accordion-item" [attr.data-expanded]="isOpen">
          <h3 class="font-sans">
            <button
              #faqTrigger
              type="button"
              [id]="triggerIdPrefix() + '-' + i"
              [attr.aria-expanded]="isOpen"
              [attr.aria-controls]="panelIdPrefix() + '-' + i"
              (click)="toggleFaq(i)"
              (keydown)="onFaqKeydown($event, i)"
              class="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-body-sm font-medium leading-copy text-ink transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-offset-[-2px]"
            >
              <span>{{ faq.question }}</span>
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
            [id]="panelIdPrefix() + '-' + i"
            [attr.aria-labelledby]="triggerIdPrefix() + '-' + i"
            [attr.inert]="isOpen ? null : true"
            class="terraco-m3-accordion-panel"
          >
            <div class="terraco-m3-accordion-body">
              <div class="px-5 pb-5">
                <p
                  class="border-t border-border-subtle/70 pt-3.5 text-ui-label font-normal leading-editorial text-ink-muted sm:text-body-sm"
                >
                  {{ faq.answer }}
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
  readonly triggerIdPrefix = input.required<string>();
  readonly panelIdPrefix = input.required<string>();
  readonly resetKey = input<unknown>(null);

  readonly expandedFaqIndex = linkedSignal<unknown, number | null>({
    source: this.resetKey,
    computation: () => null,
  });

  private readonly faqTriggers = viewChildren<ElementRef<HTMLButtonElement>>('faqTrigger');

  toggleFaq(index: number): void {
    this.expandedFaqIndex.update((current) => (current === index ? null : index));
  }

  onFaqKeydown(event: KeyboardEvent, index: number): void {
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
      this.faqTriggers()[nextIndex]?.nativeElement.focus();
    }
  }
}
