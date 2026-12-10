import { RouterLink } from '@angular/router';
import { BreadcrumbComponent } from '../shared/breadcrumb.component';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { FilterDropdownComponent } from '../shared/filter-dropdown.component';
import { InlineErrorRecoveryComponent } from '../shared/inline-error-recovery.component';
import { M3SearchBarComponent } from '../shared/m3-search-bar.component';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import { NeighborhoodGuidesNavComponent } from '../shared/neighborhood-guides-nav.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';
import { LaunchMapListCardComponent } from './launch-map-list-card.component';
import { LaunchMapComponent } from './launch-map.component';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';
import { MobileFilterSheetComponent } from './mobile-filter-sheet.component';
import { PriceRangeDropdownComponent } from './price-range-dropdown.component';

export const LAUNCH_EXPLORER_IMPORTS = [
  RouterLink,
  BreadcrumbComponent,
  FilterDropdownComponent,
  PriceRangeDropdownComponent,
  LaunchCardComponent,
  LaunchCardSkeletonComponent,
  LaunchMapComponent,
  LaunchMapListCardComponent,
  EditorialLinkComponent,
  InlineErrorRecoveryComponent,
  M3ButtonDirective,
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
  M3SearchBarComponent,
  MobileFilterSheetComponent,
  NeighborhoodGuidesNavComponent,
  TerracoIconComponent,
  ViewTransitionDirective,
] as const;
