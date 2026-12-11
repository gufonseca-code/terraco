import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { terracoImageSrcset } from '../../app.config';
import { type LaunchMediaItem } from '../../core';
import { M3ButtonDirective, M3MediaTileDirective } from '../shared/m3-tactile.directives';

const MIN_MOBILE_ASPECT_RATIO = 3 / 4;
const MAX_MOBILE_ASPECT_RATIO = 4 / 3;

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

  resolveImageSrcset(url: string): string | undefined {
    return terracoImageSrcset(url);
  }

  isPortrait(media: LaunchMediaItem): boolean {
    const width = media.width;
    const height = media.height;
    return (
      typeof width === 'number' &&
      typeof height === 'number' &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0 &&
      height > width
    );
  }

  mobileAspectRatio(media: LaunchMediaItem): string {
    const width = media.width;
    const height = media.height;
    if (
      typeof width === 'number' &&
      typeof height === 'number' &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    ) {
      const clamped = Math.min(
        MAX_MOBILE_ASPECT_RATIO,
        Math.max(MIN_MOBILE_ASPECT_RATIO, width / height),
      );
      return clamped.toFixed(4);
    }
    return MAX_MOBILE_ASPECT_RATIO.toFixed(4);
  }
}
