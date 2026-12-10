import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { type LaunchSuggestion, type NeighborhoodSuggestion } from './m3-search-bar.helpers';
import { M3OptionDirective } from './m3-tactile.directives';
import { TerracoIconComponent } from './terraco-icon.component';

@Component({
  selector: 'app-m3-search-suggestions',
  imports: [M3OptionDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './m3-search-suggestions.component.html',
})
export class M3SearchSuggestionsComponent {
  readonly listboxId = input.required<string>();
  readonly inputId = input.required<string>();
  readonly suggestions = input<readonly NeighborhoodSuggestion[]>([]);
  readonly launchSuggestions = input<readonly LaunchSuggestion[]>([]);
  readonly query = input<string>('');
  readonly activeIndex = input<number>(-1);

  readonly activeIndexChange = output<number>();
  readonly suggestionSelected = output<string>();
  readonly launchSelected = output<LaunchSuggestion>();

  readonly hasAnySuggestions = computed(
    () => this.suggestions().length > 0 || this.launchSuggestions().length > 0,
  );

  readonly trimmedQuery = computed(() => this.query().trim());

  readonly neighborhoodsGroupLabelId = computed(() => `${this.inputId()}-group-bairros`);
  readonly launchesGroupLabelId = computed(() => `${this.inputId()}-group-lancamentos`);

  optionId(index: number): string {
    return `${this.inputId()}-option-${index}`;
  }
}
