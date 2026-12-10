import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { type NeighborhoodSuggestion } from './m3-search-bar.helpers';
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
  readonly suggestions = input.required<readonly NeighborhoodSuggestion[]>();
  readonly activeIndex = input<number>(-1);

  readonly activeIndexChange = output<number>();
  readonly suggestionSelected = output<string>();

  optionId(index: number): string {
    return `${this.inputId()}-option-${index}`;
  }
}
