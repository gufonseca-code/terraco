import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { M3SearchBarComponent } from '../shared/m3-search-bar.component';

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
      labelText="Buscar por bairro, lançamento ou tipologia"
      placeholder="Bairro, lançamento ou tipologia"
      submitLabel="Explorar"
      submitSuffix="imóveis"
      size="hero"
      [(value)]="query"
      (submitted)="navigateToSearch($event)"
      (neighborhoodSelected)="navigateToNeighborhood($event)"
      (launchSelected)="navigateToLaunch($event)"
      (guideSelected)="navigateToGuide($event)"
      (cleared)="query.set('')"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSearchFormComponent {
  private readonly router = inject(Router);

  readonly query = signal<string>('');

  navigateToSearch(term: string): void {
    const trimmed = term.trim();
    this.query.set(trimmed);
    void this.router.navigate(
      ['/lancamentos'],
      trimmed ? { queryParams: { q: trimmed } } : undefined,
    );
  }

  navigateToNeighborhood(bairro: string): void {
    const trimmed = bairro.trim();
    this.query.set(trimmed);
    void this.router.navigate(
      ['/lancamentos'],
      trimmed ? { queryParams: { bairro: trimmed } } : undefined,
    );
  }

  navigateToLaunch(slug: string): void {
    const trimmed = slug.trim();
    if (!trimmed) return;
    void this.router.navigate(['/lancamentos', trimmed]);
  }

  navigateToGuide(slug: string): void {
    const trimmed = slug.trim();
    if (!trimmed) return;
    void this.router.navigate(['/bairros', trimmed]);
  }
}
