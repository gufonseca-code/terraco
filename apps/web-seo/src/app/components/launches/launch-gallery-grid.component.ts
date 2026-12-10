import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { type LaunchMediaItem } from '../../core';
import { M3ButtonDirective, M3MediaTileDirective } from '../shared/m3-tactile.directives';

@Component({
  selector: 'app-launch-gallery-grid',
  imports: [NgOptimizedImage, M3ButtonDirective, M3MediaTileDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-gallery-grid.component.html',
})
export class LaunchGalleryGridComponent {
  readonly featuredImages = input.required<readonly LaunchMediaItem[]>();
  readonly totalCount = input.required<number>();

  readonly openLightbox = output<number>();
}
