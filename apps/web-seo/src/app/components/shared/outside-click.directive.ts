import { Directive, ElementRef, inject, input, output } from '@angular/core';

export type OutsideClickContainer = HTMLElement | ElementRef<HTMLElement> | null | undefined;

/**
 * Emits when a document click occurs outside the host element or outside all
 * explicitly provided container elements.
 */
@Directive({
  selector: '[appOutsideClick]',
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class OutsideClickDirective {
  readonly outsideClickContainers = input<readonly OutsideClickContainer[] | null>(null);
  readonly outsideClickEnabled = input<boolean>(true);
  readonly appOutsideClick = output<Event>();

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  onDocumentClick(event: Event): void {
    if (!this.outsideClickEnabled()) {
      return;
    }

    const target = event.target as Node | null;
    if (!target) {
      return;
    }

    const configured = this.outsideClickContainers();
    if (configured !== null) {
      const elements = configured
        .map((item) => (item instanceof ElementRef ? item.nativeElement : item))
        .filter((el): el is HTMLElement => el != null);

      if (elements.length === 0) {
        return;
      }

      if (!elements.some((el) => el.contains(target))) {
        this.appOutsideClick.emit(event);
      }
      return;
    }

    if (!this.hostRef.nativeElement.contains(target)) {
      this.appOutsideClick.emit(event);
    }
  }
}
