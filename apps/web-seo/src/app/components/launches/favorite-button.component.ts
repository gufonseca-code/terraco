import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FavoritesService, LiveAnnouncerService } from '../../core';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

/**
 * Interactive favorite toggle button styled with the Rosa Goiaba highlight token.
 */
@Component({
  selector: 'app-favorite-button',
  imports: [TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      (click)="onToggle($event)"
      [attr.aria-pressed]="isFavorited()"
      [attr.aria-label]="
        isFavorited()
          ? 'Remover ' + nome() + ' dos favoritos'
          : 'Salvar ' + nome() + ' nos favoritos'
      "
      [class]="buttonClasses()"
    >
      <app-icon name="heart" [svgClass]="iconClasses()" />
    </button>
  `,
})
export class FavoriteButtonComponent {
  private readonly favoritesService = inject(FavoritesService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly slug = input.required<string>();
  readonly nome = input.required<string>();

  readonly isFavorited = computed(() => this.favoritesService.isFavorited(this.slug()));

  readonly buttonClasses = computed(
    () =>
      `terraco-m3-icon-toggle group inline-flex h-11 w-11 shrink-0 items-center justify-center border cursor-pointer backdrop-blur-sm ${
        this.isFavorited()
          ? 'border-highlight bg-highlight text-ink shadow-chip hover:shadow-card'
          : 'border-border-subtle bg-elevated/92 text-ink hover:border-ink/25 hover:bg-elevated hover:text-error-fg hover:shadow-card'
      }`,
  );

  readonly iconClasses = computed(
    () =>
      `h-4 w-4 transition-transform duration-[var(--duration-spring-fast)] ease-[var(--ease-spring-fast)] group-active:scale-90 motion-reduce:transition-none motion-reduce:group-active:scale-100 ${
        this.isFavorited() ? 'scale-110 motion-reduce:scale-100 fill-current' : 'scale-100'
      }`,
  );

  onToggle(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.favoritesService.toggle(this.slug());

    const count = this.favoritesService.favorites().length;
    const countLabel =
      count === 0
        ? 'Nenhum lançamento salvo'
        : count === 1
          ? '1 lançamento salvo'
          : `${count} lançamentos salvos`;
    const actionLabel = this.isFavorited() ? 'salvo nos favoritos' : 'removido dos favoritos';
    this.liveAnnouncer.announce(`${this.nome()} ${actionLabel}. ${countLabel}.`);
  }
}
