import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FooterComponent } from './footer.component';
import { MAIN_CONTENT_ID } from './layout.constants';
import { NavbarComponent } from './navbar.component';

export { MAIN_CONTENT_ID } from './layout.constants';

@Component({
  selector: 'app-page-shell',
  imports: [NavbarComponent, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <app-navbar
        [animateLogo]="animateLogo()"
        [skipTargetId]="mainContentId"
        [suppressActiveNav]="suppressActiveNav()"
      />
      <main [id]="mainContentId" tabindex="-1" [class]="resolvedMainClass()">
        <ng-content />
      </main>
      @defer (on immediate; hydrate on viewport; hydrate on interaction) {
        <app-footer />
      }
    </div>
  `,
})
export class PageShellComponent {
  readonly animateLogo = input<boolean>(false);
  readonly mainClass = input<string>('flex flex-1 flex-col');
  readonly suppressActiveNav = input<boolean>(false);
  readonly mainContentId = MAIN_CONTENT_ID;

  protected readonly resolvedMainClass = computed(() => this.mainClass().trim());
}
