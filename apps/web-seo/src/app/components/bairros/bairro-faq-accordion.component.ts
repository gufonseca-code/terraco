import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  inject,
  input,
  linkedSignal,
  viewChildren,
} from '@angular/core';
import { type BairroFaqItem } from '../../core/bairros.types';

@Component({
  selector: 'app-bairro-faq-accordion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './bairro-faq-accordion.component.html',
})
export class BairroFaqAccordionComponent {
  private readonly platformId = inject(PLATFORM_ID);

  readonly slug = input.required<string>();
  readonly nome = input.required<string>();
  readonly faqs = input.required<readonly BairroFaqItem[]>();

  readonly expandedFaqIndex = linkedSignal<string, number | null>({
    source: this.slug,
    computation: () => null,
  });

  private readonly faqTriggers = viewChildren<ElementRef<HTMLButtonElement>>('faqTrigger');

  toggleFaq(index: number): void {
    this.expandedFaqIndex.update((current) => (current === index ? null : index));
  }

  onFaqKeydown(event: KeyboardEvent, index: number, total: number): void {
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
      if (isPlatformBrowser(this.platformId)) {
        this.faqTriggers()[nextIndex]?.nativeElement.focus();
      }
    }
  }
}
