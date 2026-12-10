import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { formatPriceOrConsult, type Lancamento, type LaunchFloorPlan } from '../../core';
import { M3ButtonDirective, M3MediaTileDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

@Component({
  selector: 'app-launch-floor-plan-details',
  imports: [M3ButtonDirective, M3MediaTileDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block lg:col-span-7',
  },
  templateUrl: './launch-floor-plan-details.component.html',
})
export class LaunchFloorPlanDetailsComponent {
  readonly item = input.required<Lancamento>();
  readonly plan = input.required<LaunchFloorPlan>();

  readonly openLightbox = output<void>();
  readonly inquirePlan = output<LaunchFloorPlan>();

  formatPrice(value: number): string {
    return formatPriceOrConsult(value);
  }

  onInquirePlan(event: MouseEvent): void {
    event.preventDefault();
    this.inquirePlan.emit(this.plan());
  }
}
