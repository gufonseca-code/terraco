import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  output,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { type Lancamento, type LancamentoSummary, formatPriceOrConsult } from '../../core';
import {
  focusAdjacentOrFallback,
  getPageFocusFallback,
  isPointerOutsideElement,
  restoreFocus,
  supportsDialogClosedBy,
} from '../shared/dialog.utils';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

@Component({
  selector: 'app-favorites-comparison-dialog',
  imports: [RouterLink, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './favorites-comparison-dialog.component.html',
})
export class FavoritesComparisonDialogComponent {
  readonly isOpen = input.required<boolean>();
  readonly savedLaunches = input.required<readonly (Lancamento | LancamentoSummary)[]>();
  readonly whatsappComparatorHref = input.required<string>();
  readonly statusMessage = input('');
  readonly openerElement = input<HTMLElement | null>(null);
  readonly fallbackFocusTarget = input<HTMLElement | null>(null);

  readonly closed = output<void>();
  readonly removeRequested = output<{ readonly slug: string; readonly index: number }>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly removeButtons = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');

  readonly savedCount = computed(() => this.savedLaunches().length);

  readonly hasAnySpecialConditions = computed(() =>
    this.savedLaunches().some((launch) => this.getCondicoesEspeciais(launch).length > 0),
  );

  private pressedOutsideDialog = false;
  private wasDialogOpen = false;
  private pendingRemovalIndex: number | null = null;

  constructor() {
    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        const savedCount = this.savedLaunches().length;
        const shouldOpen = this.isOpen() && savedCount > 0;
        const fallbackTarget = this.fallbackFocusTarget();
        const closeButton = this.closeButtonRef()?.nativeElement ?? null;
        const removeButtons = this.removeButtons().map((ref) => ref.nativeElement);

        if (shouldOpen) {
          if (dialog && !dialog.open) {
            dialog.showModal();
          }
          this.wasDialogOpen = true;

          if (this.pendingRemovalIndex !== null) {
            const removedIndex = this.pendingRemovalIndex;
            this.pendingRemovalIndex = null;
            focusAdjacentOrFallback(
              removeButtons,
              removedIndex,
              closeButton ?? getPageFocusFallback(),
            );
          }
          return;
        }

        if (dialog && dialog.open) {
          dialog.close();
        }

        if (this.wasDialogOpen) {
          this.wasDialogOpen = false;
          this.pendingRemovalIndex = null;
          const opener = this.openerElement();

          if (savedCount > 0) {
            restoreFocus(opener, fallbackTarget ?? getPageFocusFallback());
          } else {
            restoreFocus(null, getPageFocusFallback());
          }
        }
      },
    });
  }

  close(): void {
    this.closed.emit();
  }

  removeLaunch(slug: string, index: number): void {
    this.pendingRemovalIndex = index >= 0 ? index : 0;
    this.removeRequested.emit({ slug, index });
  }

  onDialogClose(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  onDialogPointerDown(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    this.pressedOutsideDialog = !!dialog && isPointerOutsideElement(event, dialog);
  }

  onDialogPointerUp(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    if (this.pressedOutsideDialog && dialog && isPointerOutsideElement(event, dialog)) {
      this.close();
    }
    this.pressedOutsideDialog = false;
  }

  getCondicoesEspeciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return 'condicoesEspeciais' in launch && Array.isArray(launch.condicoesEspeciais)
      ? launch.condicoesEspeciais
      : [];
  }

  getDiferenciais(launch: Lancamento | LancamentoSummary): readonly string[] {
    return 'diferenciais' in launch && Array.isArray(launch.diferenciais)
      ? launch.diferenciais
      : [];
  }

  formatValue(value: string | undefined): string {
    const trimmed = value?.trim();
    return trimmed ? trimmed : 'Sob consulta';
  }

  formatPrice(value: number | undefined): string {
    return formatPriceOrConsult(value);
  }
}
