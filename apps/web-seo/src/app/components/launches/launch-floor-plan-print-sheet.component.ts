import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  type FloorPlanPriceRange,
  formatPriceOrConsult,
  type Lancamento,
  type LaunchFloorPlan,
} from '../../core';
import { captureActiveElement, getPageFocusFallback, restoreFocus } from '../shared/dialog.utils';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

const PRINTING_BODY_CLASS = 'terraco-printing-sheet';

@Component({
  selector: 'app-launch-floor-plan-print-sheet',
  imports: [DialogBackdropDismissDirective, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-floor-plan-print-sheet.component.html',
})
export class LaunchFloorPlanPrintSheetComponent {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  readonly item = input.required<Lancamento>();
  readonly plan = input.required<LaunchFloorPlan>();
  readonly priceRange = input<FloorPlanPriceRange | null>(null);
  readonly isOpen = input<boolean>(false);
  readonly openerElement = input<HTMLElement | null>(null);
  readonly closed = output<void>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private wasDialogOpen = false;
  private capturedOpener: HTMLElement | null = null;

  protected readonly backdropTargets = computed(() => [this.dialogRef()?.nativeElement]);

  readonly dialogAriaLabel = computed(
    () => `Ficha técnica da planta ${this.plan().titulo} — ${this.item().nome}`,
  );

  constructor() {
    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        if (!dialog) return;

        if (this.isOpen()) {
          if (!this.wasDialogOpen) {
            this.capturedOpener = this.openerElement() ? null : captureActiveElement();
          }
          if (!dialog.open) {
            dialog.showModal();
          }
          this.wasDialogOpen = true;
          return;
        }

        if (dialog.open) {
          dialog.close();
        }
        this.clearPrintingState();

        if (this.wasDialogOpen) {
          this.wasDialogOpen = false;
          const opener = this.openerElement() ?? this.capturedOpener;
          this.capturedOpener = null;
          restoreFocus(opener, getPageFocusFallback());
        }
      },
    });

    this.destroyRef.onDestroy(() => {
      this.clearPrintingState();
    });
  }

  formatPrice(value: number): string {
    return formatPriceOrConsult(value);
  }

  onPrint(): void {
    const win = this.document.defaultView;
    const body = this.document.body;
    body?.classList.add(PRINTING_BODY_CLASS);

    if (!win || typeof win.print !== 'function') {
      this.clearPrintingState();
      return;
    }

    const cleanup = () => {
      this.clearPrintingState();
    };
    win.addEventListener('afterprint', cleanup, { once: true });
    try {
      win.print();
    } finally {
      this.clearPrintingState();
    }
  }

  close(): void {
    this.clearPrintingState();
    this.dialogRef()?.nativeElement.close();
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  onDialogClose(): void {
    this.clearPrintingState();
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  private clearPrintingState(): void {
    this.document.body?.classList.remove(PRINTING_BODY_CLASS);
  }
}
