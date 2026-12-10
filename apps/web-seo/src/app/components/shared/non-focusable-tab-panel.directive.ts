import { TabPanel } from '@angular/aria/tabs';
import { Directive, ElementRef, afterRenderEffect, inject } from '@angular/core';

/**
 * Removes the default `tabindex="0"` host binding that `@angular/aria/tabs`'s
 * `TabPanel` adds to visible `role="tabpanel"` containers.
 *
 * Tall static or control-bearing tabpanels cannot fit between stacked sticky
 * top/bottom overlays on mobile viewports (`390x844`) and would violate
 * WCAG 2.4.11 / 2.4.12 (Focus Not Obscured) if placed in the Tab sequence.
 * Keeping `role="tabpanel"`, `aria-labelledby`, `aria-controls`, and `inert`
 * intact preserves ARIA tab semantics while letting Tab advance cleanly to the
 * next interactive control.
 */
@Directive({
  selector: '[ngTabPanel][appNonFocusableTabPanel]',
  host: {
    '[attr.tabindex]': 'null',
  },
})
export class NonFocusableTabPanelDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly tabPanel = inject(TabPanel);

  constructor() {
    afterRenderEffect({
      write: () => {
        // Re-run whenever TabPanel visibility toggles (which updates TabPanel's attr.tabindex binding).
        this.tabPanel.visible();
        this.elementRef.nativeElement.removeAttribute('tabindex');
      },
    });
  }
}
