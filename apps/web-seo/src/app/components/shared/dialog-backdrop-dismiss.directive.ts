import { Directive, ElementRef, inject, input, output } from '@angular/core';
import { isPointerOutsideElement, supportsDialogClosedBy } from './dialog.utils';

/**
 * Light-dismiss directive for native `<dialog>` elements.
 * Falls back to pointerdown/pointerup bounding-box checks when native
 * `<dialog closedby="any">` support is absent, and optionally dismisses on
 * explicit backdrop target elements (such as a full-viewport lightbox stage).
 */
@Directive({
  selector: 'dialog[appDialogBackdropDismiss]',
  host: {
    '(pointerdown)': 'onPointerDown($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerCancel()',
  },
})
export class DialogBackdropDismissDirective {
  readonly backdropTargets = input<readonly (HTMLElement | null | undefined)[]>([]);
  readonly appDialogBackdropDismiss = output<void>();

  private readonly dialogRef = inject<ElementRef<HTMLDialogElement>>(ElementRef);
  private pressedOutside = false;

  onPointerDown(event: PointerEvent): void {
    this.pressedOutside = this.isBackdropDismissEvent(event);
  }

  onPointerUp(event: PointerEvent): void {
    if (this.pressedOutside && this.isBackdropDismissEvent(event)) {
      this.appDialogBackdropDismiss.emit();
    }
    this.pressedOutside = false;
  }

  onPointerCancel(): void {
    this.pressedOutside = false;
  }

  private isBackdropDismissEvent(event: PointerEvent): boolean {
    const target = event.target;
    if (target !== null && this.backdropTargets().some((el) => el != null && target === el)) {
      return true;
    }

    if (supportsDialogClosedBy()) {
      return false;
    }

    return isPointerOutsideElement(event, this.dialogRef.nativeElement);
  }
}
