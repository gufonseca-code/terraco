import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { FaqRovingFocusDirective } from './faq-roving-focus.directive';
import { M3AccordionTriggerDirective } from './m3-tactile.directives';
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
  imports: [FaqRovingFocusDirective, M3AccordionTriggerDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <div appFaqRovingFocus class="terraco-m3-accordion-group">
      @for (item of items(); track $index + '-' + item.question; let i = $index) {
        @let isOpen = expandedIndex() === i;
        <div class="terraco-m3-accordion-item" [attr.data-expanded]="isOpen">
          <h3 class="font-sans">
            <button
              type="button"
              appM3AccordionTrigger
              [id]="idPrefix() + '-trigger-' + i"
              [attr.aria-expanded]="isOpen"
              [attr.aria-controls]="idPrefix() + '-panel-' + i"
              (click)="toggle(i)"
              class="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left type-body-md font-medium text-ink focus-visible:outline-offset-[-2px]"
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
            [attr.inert]="isBrowser && !isOpen ? true : null"
            class="terraco-m3-accordion-panel"
          >
            <div class="terraco-m3-accordion-body">
              <div class="px-5 pb-5">
                <p
                  class="border-t border-border-subtle/70 pt-3.5 type-ui-label font-normal leading-relaxed text-ink-muted sm:text-body-md"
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
  protected readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly items = input.required<readonly FaqAccordionItem[]>();
  readonly idPrefix = input.required<string>();
  readonly resetKey = input<unknown>(undefined);
  readonly defaultExpandedIndex = input<number | null>(null);

  readonly expandedIndex = linkedSignal<unknown, number | null>({
    source: this.resetKey,
    computation: () => {
      const initial = this.defaultExpandedIndex();
      return initial !== null && initial >= 0 && initial < this.items().length ? initial : null;
    },
  });

  toggle(index: number): void {
    this.expandedIndex.update((current) => (current === index ? null : index));
  }
}
