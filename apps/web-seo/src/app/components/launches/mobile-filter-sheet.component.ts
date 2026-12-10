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
  signal,
  viewChild,
} from '@angular/core';
import { type LancamentoAmenitySlug } from '../../core/lancamentos.helpers';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import {
  getPageFocusFallback,
  hasActiveCssTransition,
  restoreFocus,
  trapFocusOnTab,
} from '../shared/dialog.utils';
import { type FilterDropdownOption } from '../shared/filter-dropdown.component';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  AMENITY_PRESETS,
  BATHROOMS_DROPDOWN_OPTIONS,
  OBJETIVO_PRESETS,
  PRICE_MAX_RANGE_OPTIONS,
  PRICE_MIN_DROPDOWN_OPTIONS,
  STAGE_DROPDOWN_OPTIONS,
  SUITES_DROPDOWN_OPTIONS,
} from './launch-explorer-presets.helpers';

@Component({
  selector: 'app-mobile-filter-sheet',
  imports: [
    DialogBackdropDismissDirective,
    M3ButtonDirective,
    M3ChipDirective,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mobile-filter-sheet.component.html',
})
export class MobileFilterSheetComponent {
  private readonly destroyRef = inject(DestroyRef);

  readonly isOpen = input.required<boolean>();
  readonly openerElement = input<HTMLElement | null>(null);
  readonly resultCount = input.required<number>();
  readonly activeFilterCount = input<number>(0);

  readonly neighborhoodOptions = input<readonly FilterDropdownOption[]>([]);
  readonly selectedNeighborhoodValue = input<string>('Todos');
  readonly objetivoOptions = input<readonly FilterDropdownOption[]>(OBJETIVO_PRESETS);
  readonly selectedObjetivoValue = input<string>('todos');
  readonly stageOptions = input<readonly FilterDropdownOption[]>(STAGE_DROPDOWN_OPTIONS);
  readonly selectedStageValue = input<string>('todos');
  readonly tipologiaOptions = input.required<readonly FilterDropdownOption[]>();
  readonly selectedTipologiaValue = input<string>('Todas');
  readonly minPriceOptions = input<readonly FilterDropdownOption[]>(PRICE_MIN_DROPDOWN_OPTIONS);
  readonly selectedMinPriceValue = input<string>('todos');
  readonly priceOptions = input<readonly FilterDropdownOption[]>(PRICE_MAX_RANGE_OPTIONS);
  readonly selectedPriceValue = input<string>('todos');
  readonly areaOptions = input.required<readonly FilterDropdownOption[]>();
  readonly selectedAreaValue = input<string>('todas');
  readonly suitesOptions = input<readonly FilterDropdownOption[]>(SUITES_DROPDOWN_OPTIONS);
  readonly selectedSuitesValue = input<string>('todas');
  readonly bathroomsOptions = input<readonly FilterDropdownOption[]>(BATHROOMS_DROPDOWN_OPTIONS);
  readonly selectedBathroomsValue = input<string>('todos');
  readonly parkingOptions = input.required<readonly FilterDropdownOption[]>();
  readonly selectedParkingValue = input<string>('todas');
  readonly deliveryOptions = input.required<readonly FilterDropdownOption[]>();
  readonly selectedDeliveryValue = input<string>('todas');
  readonly amenityOptions =
    input<readonly { readonly value: LancamentoAmenitySlug; readonly label: string }[]>(
      AMENITY_PRESETS,
    );
  readonly selectedAmenities = input<readonly LancamentoAmenitySlug[]>([]);

  readonly closed = output<void>();
  readonly neighborhoodSelected = output<string>();
  readonly objetivoSelected = output<string>();
  readonly stageSelected = output<string>();
  readonly tipologiaSelected = output<string>();
  readonly minPriceSelected = output<string>();
  readonly priceSelected = output<string>();
  readonly areaSelected = output<string>();
  readonly suitesSelected = output<string>();
  readonly bathroomsSelected = output<string>();
  readonly parkingSelected = output<string>();
  readonly deliverySelected = output<string>();
  readonly amenityToggled = output<LancamentoAmenitySlug>();
  readonly clearFiltersRequested = output<void>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  private readonly contentMounted = signal(false);
  readonly showContent = computed(() => this.isOpen() || this.contentMounted());

  readonly resultsCtaLabel = computed(() => {
    const count = this.resultCount();
    if (count === 0) {
      return 'Nenhum lançamento encontrado';
    }
    if (count === 1) {
      return 'Ver 1 lançamento';
    }
    return `Ver ${count} lançamentos`;
  });

  private wasDialogOpen = false;
  private exitCleanupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        const shouldOpen = this.isOpen();

        if (shouldOpen) {
          this.clearExitCleanupTimer();
          this.contentMounted.set(true);
          if (dialog && !dialog.open) {
            if (typeof dialog.showModal === 'function') {
              dialog.showModal();
            } else {
              dialog.setAttribute('open', '');
            }
            const closeBtn = this.closeButtonRef()?.nativeElement;
            if (closeBtn) {
              closeBtn.focus();
            }
          }
          this.wasDialogOpen = true;
          return;
        }

        if (dialog && dialog.open) {
          if (typeof dialog.close === 'function') {
            dialog.close();
          } else {
            dialog.removeAttribute('open');
          }
        }

        if (this.wasDialogOpen) {
          this.wasDialogOpen = false;
          restoreFocus(this.openerElement(), getPageFocusFallback());

          if (hasActiveCssTransition(dialog)) {
            this.scheduleExitCleanup();
          } else {
            this.contentMounted.set(false);
          }
        }
      },
    });

    this.destroyRef.onDestroy(() => {
      this.clearExitCleanupTimer();
    });
  }

  isOptionSelected(selected: string, value: string): boolean {
    return selected.trim().toLowerCase() === value.trim().toLowerCase();
  }

  isAmenitySelected(slug: LancamentoAmenitySlug): boolean {
    return this.selectedAmenities().includes(slug);
  }

  close(): void {
    this.closed.emit();
  }

  onDialogClose(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  onDialogKeydown(event: KeyboardEvent): void {
    if (!this.isOpen()) {
      return;
    }
    trapFocusOnTab(event, this.dialogRef()?.nativeElement);
  }

  onDialogTransitionEnd(event: TransitionEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog || event.target !== dialog || dialog.open || this.isOpen()) {
      return;
    }
    this.clearExitCleanupTimer();
    this.contentMounted.set(false);
  }

  private scheduleExitCleanup(): void {
    this.clearExitCleanupTimer();
    this.exitCleanupTimer = setTimeout(() => {
      this.exitCleanupTimer = null;
      if (!this.isOpen()) {
        this.contentMounted.set(false);
      }
    }, 450);
  }

  private clearExitCleanupTimer(): void {
    if (this.exitCleanupTimer !== null) {
      clearTimeout(this.exitCleanupTimer);
      this.exitCleanupTimer = null;
    }
  }
}
