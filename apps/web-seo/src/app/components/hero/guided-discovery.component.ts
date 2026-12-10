import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BairrosService } from '../../core/bairros.service';
import { LancamentosService } from '../../core/lancamentos.service';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import {
  type NeighborhoodGuideLink,
  NeighborhoodGuidesNavComponent,
} from '../shared/neighborhood-guides-nav.component';
import { SectionHandoffComponent } from '../shared/section-handoff.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { OBJETIVO_OPTIONS, buildCatalogEntrySubtitle } from './guided-discovery.helpers';

@Component({
  selector: 'app-guided-discovery',
  imports: [
    RouterLink,
    M3ButtonDirective,
    M3ChipDirective,
    NeighborhoodGuidesNavComponent,
    SectionHandoffComponent,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './guided-discovery.component.html',
})
export class GuidedDiscoveryComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);

  readonly objetivoOptions = OBJETIVO_OPTIONS;

  readonly catalogSubtitle = computed(() =>
    buildCatalogEntrySubtitle(this.lancamentosService.lancamentos().length),
  );

  readonly neighborhoodGuides = computed<readonly NeighborhoodGuideLink[]>(() =>
    this.bairrosService.bairros().map((guide) => ({
      label: guide.nome,
      route: `/bairros/${guide.slug}`,
    })),
  );
}
