import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import {
  buildGalleryCategoryOptions,
  isAllowedMediaEmbedUrl,
  type GalleryCategoryOption,
  type LaunchEmbedMediaItem,
  type LaunchMediaCategoryFilter,
  type LaunchMediaItem,
  type LaunchMediaMode,
} from '../../core';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3MediaTileDirective,
} from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

const MIN_MOBILE_ASPECT_RATIO = 3 / 4;
const MAX_MOBILE_ASPECT_RATIO = 4 / 3;
const MAX_GRID_PHOTOS = 8;

@Component({
  selector: 'app-launch-gallery-grid',
  imports: [
    NgOptimizedImage,
    M3ButtonDirective,
    M3ChipDirective,
    M3MediaTileDirective,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-gallery-grid.component.html',
})
export class LaunchGalleryGridComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly featuredImages = input.required<readonly LaunchMediaItem[]>();
  readonly totalCount = input.required<number>();
  readonly allImages = input<readonly LaunchMediaItem[] | null>(null);
  readonly videos = input<readonly LaunchEmbedMediaItem[]>([]);
  readonly tour360 = input<LaunchEmbedMediaItem | null>(null);
  readonly launchSlug = input<string>('');

  readonly openLightbox = output<number>();
  readonly openCategoryLightbox = output<{
    category: LaunchMediaCategoryFilter;
    index: number;
  }>();
  readonly openMediaHub = output<LaunchMediaMode>();

  readonly selectedCategory = linkedSignal<string, LaunchMediaCategoryFilter>({
    source: this.launchSlug,
    computation: () => 'all',
  });

  readonly activeMediaMode = linkedSignal<string, LaunchMediaMode>({
    source: this.launchSlug,
    computation: () => 'photos',
  });

  readonly activeVideoIndex = linkedSignal<string, number>({
    source: this.launchSlug,
    computation: () => 0,
  });

  readonly iframeActivated = linkedSignal<
    { slug: string; mode: LaunchMediaMode; videoIndex: number },
    boolean
  >({
    source: () => ({
      slug: this.launchSlug(),
      mode: this.activeMediaMode(),
      videoIndex: this.activeVideoIndex(),
    }),
    computation: () => false,
  });

  readonly sourceImages = computed<readonly LaunchMediaItem[]>(
    () => this.allImages() ?? this.featuredImages(),
  );

  readonly validVideos = computed<readonly LaunchEmbedMediaItem[]>(() =>
    this.videos().filter((item) => isAllowedMediaEmbedUrl(item.url)),
  );

  readonly validTour360 = computed<LaunchEmbedMediaItem | null>(() => {
    const candidate = this.tour360();
    return candidate && isAllowedMediaEmbedUrl(candidate.url) ? candidate : null;
  });

  readonly hasVideos = computed(() => this.validVideos().length > 0);
  readonly hasTour360 = computed(() => this.validTour360() !== null);
  readonly hasEmbeds = computed(() => this.hasVideos() || this.hasTour360());

  readonly primaryVideo = computed<LaunchEmbedMediaItem | null>(
    () => this.validVideos()[0] ?? null,
  );

  readonly activeEmbed = computed<LaunchEmbedMediaItem | null>(() => {
    const mode = this.activeMediaMode();
    if (mode === 'video') {
      const list = this.validVideos();
      if (list.length === 0) return null;
      const idx = Math.min(Math.max(0, this.activeVideoIndex()), list.length - 1);
      return list[idx] ?? null;
    }
    if (mode === 'tour360') {
      return this.validTour360();
    }
    return null;
  });

  readonly activeEmbedSafeUrl = computed<SafeResourceUrl | null>(() => {
    if (!this.iframeActivated()) {
      return null;
    }
    const embed = this.activeEmbed();
    if (!embed || !isAllowedMediaEmbedUrl(embed.url)) {
      return null;
    }
    return this.sanitizer.bypassSecurityTrustResourceUrl(embed.url);
  });

  readonly categoryOptions = computed<readonly GalleryCategoryOption[]>(() =>
    buildGalleryCategoryOptions(this.sourceImages()),
  );

  readonly showCategoryChips = computed(() => this.categoryOptions().length > 2);

  readonly filteredImages = computed<readonly LaunchMediaItem[]>(() => {
    const category = this.selectedCategory();
    const list = this.sourceImages();
    if (category === 'all') {
      return list;
    }
    return list.filter((media) => media.category === category);
  });

  readonly displayedImages = computed<readonly LaunchMediaItem[]>(() => {
    const category = this.selectedCategory();
    if (category === 'all' && this.allImages() === null) {
      return this.featuredImages();
    }
    const limit = this.primaryVideo() ? MAX_GRID_PHOTOS - 2 : MAX_GRID_PHOTOS;
    return this.filteredImages().slice(0, Math.max(1, limit));
  });

  readonly fallbackPosterUrl = computed<string | null>(() => this.sourceImages()[0]?.url ?? null);

  selectCategory(category: LaunchMediaCategoryFilter): void {
    this.selectedCategory.set(category);
  }

  selectMediaMode(mode: LaunchMediaMode): void {
    if (mode === 'video' && !this.hasVideos()) return;
    if (mode === 'tour360' && !this.hasTour360()) return;
    this.activeMediaMode.set(mode);
  }

  selectVideo(index: number): void {
    this.activeVideoIndex.set(index);
  }

  activateEmbed(): void {
    const embed = this.activeEmbed();
    if (!embed || !isAllowedMediaEmbedUrl(embed.url)) {
      return;
    }
    this.iframeActivated.set(true);
  }

  onPhotoTileClick(index: number): void {
    this.openLightbox.emit(index);
    this.openCategoryLightbox.emit({
      category: this.selectedCategory(),
      index,
    });
  }

  onViewAllClick(): void {
    this.openLightbox.emit(0);
    this.openCategoryLightbox.emit({
      category: this.selectedCategory(),
      index: 0,
    });
  }

  onOpenVideoHub(): void {
    this.openMediaHub.emit('video');
  }

  onOpenActiveEmbedFullscreen(): void {
    const mode = this.activeMediaMode();
    if (mode === 'video' || mode === 'tour360') {
      this.openMediaHub.emit(mode);
    }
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
