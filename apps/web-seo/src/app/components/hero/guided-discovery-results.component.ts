import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { type GuidedMatchPreview } from './guided-discovery.helpers';

@Component({
  selector: 'app-guided-discovery-results',
  imports: [RouterLink, EditorialLinkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './guided-discovery-results.component.html',
})
export class GuidedDiscoveryResultsComponent {
  readonly matches = input.required<readonly GuidedMatchPreview[]>();
}
