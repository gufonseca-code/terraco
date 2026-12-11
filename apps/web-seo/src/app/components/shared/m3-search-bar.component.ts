import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { BairrosService, LancamentosService, filterLancamentos } from '../../core';
import { formatWebMcpLaunchSummaries } from '../../core/webmcp.providers';
import {
  type LaunchSearchEntry,
  type LaunchSuggestion,
  type NeighborhoodCount,
  type NeighborhoodSuggestion,
  type SearchSuggestionItem,
  aggregateNeighborhoods,
  extractLaunchSearchEntries,
  filterAndSortLaunches,
  filterAndSortNeighborhoods,
} from './m3-search-bar.helpers';
import { M3SearchSuggestionsComponent } from './m3-search-suggestions.component';
import { M3ButtonDirective, type M3ButtonVariant } from './m3-tactile.directives';
import { OutsideClickDirective } from './outside-click.directive';
import { TerracoIconComponent } from './terraco-icon.component';

@Component({
  selector: 'app-m3-search-bar',
  imports: [
    M3ButtonDirective,
    M3SearchSuggestionsComponent,
    OutsideClickDirective,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block relative z-20',
    '[class.z-40]': 'isDropdownVisible()',
    style: 'view-transition-name: terraco-search-bar',
  },
  templateUrl: './m3-search-bar.component.html',
})
export class M3SearchBarComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService, { optional: true });

  readonly inputId = input<string>('terraco-search');
  readonly ariaLabel = input<string>('Buscar lançamentos');
  readonly labelText = input<string>('Buscar por bairro ou lançamento');
  readonly placeholder = input<string>('Bairro ou lançamento');
  readonly submitLabel = input<string>('Buscar');
  readonly submitSuffix = input<string>('');
  readonly submitVariant = input<M3ButtonVariant>('primary');
  readonly value = model<string>('');
  readonly size = input<'hero' | 'compact'>('hero');

  readonly submitted = output<string>();
  readonly neighborhoodSelected = output<string>();
  readonly launchSelected = output<LaunchSuggestion>();
  readonly cleared = output<void>();

  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('inputRef');

  readonly query = linkedSignal(() => this.value());
  readonly isFocused = signal<boolean>(false);
  readonly isDismissed = signal<boolean>(false);
  readonly activeIndex = signal<number>(-1);

  readonly listboxId = computed(() => `${this.inputId()}-neighborhoods-listbox`);

  /** Unique neighborhoods extracted live from available launches and published guides. */
  private readonly availableNeighborhoods = computed<readonly NeighborhoodCount[]>(() =>
    aggregateNeighborhoods(
      this.lancamentosService.lancamentos(),
      this.bairrosService?.bairros?.() ?? [],
    ),
  );

  /** Available launches extracted live for grouped autocomplete suggestions. */
  private readonly availableLaunches = computed<readonly LaunchSearchEntry[]>(() =>
    extractLaunchSearchEntries(this.lancamentosService.lancamentos()),
  );

  readonly matchingNeighborhoods = computed<readonly NeighborhoodSuggestion[]>(() =>
    filterAndSortNeighborhoods(this.availableNeighborhoods(), this.query()),
  );

  readonly matchingLaunches = computed<readonly LaunchSuggestion[]>(() =>
    filterAndSortLaunches(this.availableLaunches(), this.query(), this.availableNeighborhoods()),
  );

  readonly allSuggestions = computed<readonly SearchSuggestionItem[]>(() => [
    ...this.matchingNeighborhoods().map((item) => ({ kind: 'neighborhood' as const, ...item })),
    ...this.matchingLaunches().map((item) => ({ kind: 'launch' as const, ...item })),
  ]);

  readonly isDropdownVisible = computed(
    () =>
      this.isFocused() &&
      !this.isDismissed() &&
      (this.allSuggestions().length > 0 || this.query().trim().length > 0),
  );

  readonly activeOptionId = computed<string | null>(() => {
    if (!this.isDropdownVisible()) return null;
    const idx = this.activeIndex();
    if (idx < 0 || idx >= this.allSuggestions().length) {
      return null;
    }
    return this.optionId(idx);
  });

  readonly barClasses = computed(() => {
    const open = this.isDropdownVisible();
    const isHero = this.size() === 'hero';
    const padding = isHero ? 'p-1.5 pl-2.5' : 'p-1.5 pl-2';
    const openState = open
      ? 'terraco-m3-search--open border-border-control-focus shadow-floating'
      : 'border-border-control shadow-chip hover:border-ink-muted focus-within:border-border-control-focus focus-within:shadow-card';

    return `terraco-m3-search flex w-full items-center gap-1.5 border bg-surface-container-low ${padding} ${openState}`;
  });

  readonly submitButtonClasses = computed(() => {
    const isHero = this.size() === 'hero';
    return isHero
      ? 'type-ui-label inline-flex min-h-[44px] shrink-0 items-center justify-center px-5 py-2.5 sm:px-6'
      : 'type-ui-label inline-flex min-h-[44px] shrink-0 items-center justify-center px-5 py-2 lg:min-h-[40px]';
  });

  optionId(index: number): string {
    return `${this.inputId()}-option-${index}`;
  }

  focusInput(): void {
    this.inputRef()?.nativeElement.focus();
  }

  onFocus(): void {
    this.isFocused.set(true);
    this.isDismissed.set(false);
  }

  onBlur(): void {
    this.isFocused.set(false);
    this.activeIndex.set(-1);
  }

  onInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const nextValue = target?.value ?? '';
    this.query.set(nextValue);
    this.isFocused.set(true);
    this.isDismissed.set(false);
    this.activeIndex.set(-1);
    this.value.set(nextValue);
  }

  onKeydown(event: KeyboardEvent): void {
    const options = this.allSuggestions();
    const open = this.isDropdownVisible();

    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        this.isDismissed.set(true);
        this.activeIndex.set(-1);
      }
      return;
    }

    if (options.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        this.isFocused.set(true);
        this.isDismissed.set(false);
        this.activeIndex.set(event.altKey ? -1 : 0);
        return;
      }
      this.activeIndex.update((idx) => (idx + 1) % options.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        this.isFocused.set(true);
        this.isDismissed.set(false);
        this.activeIndex.set(options.length - 1);
        return;
      }
      this.activeIndex.update((idx) => (idx <= 0 ? options.length - 1 : idx - 1));
      return;
    }

    if (!open) {
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      this.activeIndex.set(-1);
      return;
    }

    if (event.key === 'Enter' && this.activeIndex() >= 0) {
      const selected = options[this.activeIndex()];
      if (selected) {
        event.preventDefault();
        if (selected.kind === 'neighborhood') {
          this.selectNeighborhood(selected.name);
        } else {
          this.selectLaunch(selected);
        }
      }
    }
  }

  setActiveIndex(index: number): void {
    this.activeIndex.set(index);
  }

  selectNeighborhood(name: string): void {
    this.query.set(name);
    this.isDismissed.set(true);
    this.activeIndex.set(-1);
    this.value.set(name);
    this.neighborhoodSelected.emit(name);
  }

  selectLaunch(launch: LaunchSuggestion): void {
    this.query.set(launch.name);
    this.isDismissed.set(true);
    this.activeIndex.set(-1);
    this.value.set(launch.name);
    this.launchSelected.emit(launch);
  }

  handleSubmit(event: Event): void {
    event.preventDefault();
    const trimmed = this.readSubmittedQuery(event).trim();
    this.query.set(trimmed);
    this.value.set(trimmed);
    this.isDismissed.set(true);
    this.activeIndex.set(-1);
    this.submitted.emit(trimmed);

    const webMcpEvent = event as Event & {
      readonly agentInvoked?: boolean;
      respondWith?: (response: Promise<unknown> | unknown) => void;
    };
    if (typeof webMcpEvent.respondWith === 'function' && webMcpEvent.agentInvoked !== false) {
      webMcpEvent.respondWith(this.resolveWebMcpSearchResponse(trimmed));
    }
  }

  private readSubmittedQuery(event: Event): string {
    const form =
      event.currentTarget instanceof HTMLFormElement
        ? event.currentTarget
        : event.target instanceof HTMLFormElement
          ? event.target
          : null;

    if (form) {
      const formDataValue = new FormData(form).get('q');
      if (typeof formDataValue === 'string') {
        return formDataValue;
      }
    }

    const liveInputValue = this.inputRef()?.nativeElement.value;
    if (typeof liveInputValue === 'string' && liveInputValue.length > 0) {
      return liveInputValue;
    }

    return this.query();
  }

  private async resolveWebMcpSearchResponse(query: string): Promise<string> {
    const all =
      typeof this.lancamentosService.loadLancamentos === 'function'
        ? await this.lancamentosService.loadLancamentos()
        : this.lancamentosService.lancamentos();
    const filtered = filterLancamentos(query, 'Todos', all);
    return JSON.stringify(formatWebMcpLaunchSummaries(filtered));
  }

  handleClear(): void {
    this.query.set('');
    this.isDismissed.set(false);
    this.activeIndex.set(-1);
    this.value.set('');
    this.cleared.emit();
    this.focusInput();
  }

  onOutsideClick(): void {
    this.isFocused.set(false);
    this.activeIndex.set(-1);
  }
}
