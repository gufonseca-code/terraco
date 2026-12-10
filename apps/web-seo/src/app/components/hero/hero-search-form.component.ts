import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { BairrosService, LancamentosService, QUICK_NEIGHBORHOODS } from '../../core';
import {
  collectKnownNeighborhoodNames,
  resolveKnownNeighborhoodName,
} from '../launches/launch-explorer-neighborhood.helpers';
import { M3SearchBarComponent } from '../shared/m3-search-bar.component';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';

@Component({
  selector: 'app-hero-search-form',
  imports: [M3SearchBarComponent],
  host: {
    class: 'block max-w-lg',
  },
  template: `
    <app-m3-search-bar
      inputId="hero-search"
      ariaLabel="Buscar lançamentos"
      labelText="Buscar por bairro ou lançamento"
      placeholder="Bairro ou lançamento"
      submitLabel="Buscar"
      submitSuffix="imóveis"
      size="hero"
      [(value)]="query"
      (submitted)="navigateToSearch($event)"
      (neighborhoodSelected)="navigateToNeighborhood($event)"
      (launchSelected)="navigateToLaunch($event)"
      (cleared)="query.set('')"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSearchFormComponent {
  private readonly router = inject(Router);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);

  readonly query = signal<string>('');

  navigateToNeighborhood(bairro: string): void {
    const trimmed = bairro.trim();
    this.query.set(trimmed);
    void this.router.navigate(
      ['/lancamentos'],
      trimmed ? { queryParams: { bairro: trimmed } } : undefined,
    );
  }

  navigateToLaunch(launch: LaunchSuggestion): void {
    const slug = launch.slug.trim();
    if (slug) {
      this.query.set(launch.name.trim());
      void this.router.navigate(['/lancamentos', slug]);
      return;
    }
    this.navigateToSearch(launch.name);
  }

  navigateToSearch(term: string): void {
    const trimmed = term.trim();
    this.query.set(trimmed);
    if (!trimmed) {
      void this.router.navigate(['/lancamentos']);
      return;
    }

    const matchedNeighborhood = resolveKnownNeighborhoodName(
      trimmed,
      collectKnownNeighborhoodNames(
        this.lancamentosService.quickNeighborhoods?.() ?? [],
        this.lancamentosService.lancamentos?.() ?? [],
        this.bairrosService.bairros?.() ?? [],
        QUICK_NEIGHBORHOODS,
      ),
    );
    if (matchedNeighborhood) {
      void this.router.navigate(['/lancamentos'], {
        queryParams: { bairro: matchedNeighborhood },
      });
      return;
    }

    void this.router.navigate(['/lancamentos'], { queryParams: { q: trimmed } });
  }
}
