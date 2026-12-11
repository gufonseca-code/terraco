import { computed, linkedSignal, type Signal } from '@angular/core';
import { type DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import {
  buildDownloadFilename,
  buildGalleryCategoryOptions,
  isAllowedMediaEmbedUrl,
  type GalleryCategoryOption,
  type LaunchEmbedMediaItem,
  type LaunchMediaCategoryFilter,
  type LaunchMediaItem,
  type LaunchMediaMode,
} from '../../core';

export interface LightboxMediaStateConfig {
  readonly isOpen: Signal<boolean>;
  readonly images: Signal<readonly LaunchMediaItem[]>;
  readonly initialIndex: Signal<number>;
  readonly enableCategories: Signal<boolean>;
  readonly initialCategory: Signal<LaunchMediaCategoryFilter>;
  readonly initialMode: Signal<LaunchMediaMode>;
  readonly videos: Signal<readonly LaunchEmbedMediaItem[]>;
  readonly tour360: Signal<LaunchEmbedMediaItem | null>;
  readonly sanitizer: DomSanitizer;
}

export function clampLightboxIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(index) || index < 0) return 0;
  if (index >= length) return length - 1;
  return Math.floor(index);
}

export class LightboxMediaState {
  readonly validVideos: Signal<readonly LaunchEmbedMediaItem[]>;
  readonly validTour360: Signal<LaunchEmbedMediaItem | null>;
  readonly hasVideos: Signal<boolean>;
  readonly hasTour360: Signal<boolean>;
  readonly hasEmbeds: Signal<boolean>;
  readonly activeMode;
  readonly selectedCategory;
  readonly activeVideoIndex;
  readonly iframeActivated;
  readonly categoryOptions: Signal<readonly GalleryCategoryOption[]>;
  readonly showCategoryChips: Signal<boolean>;
  readonly filteredImages: Signal<readonly LaunchMediaItem[]>;
  readonly currentIndex;
  readonly totalImages: Signal<number>;
  readonly hasMultiple: Signal<boolean>;
  readonly activeEmbed: Signal<LaunchEmbedMediaItem | null>;
  readonly activeEmbedSafeUrl: Signal<SafeResourceUrl | null>;
  readonly fallbackPosterUrl: Signal<string | null>;
  readonly currentImage: Signal<LaunchMediaItem | null>;
  readonly hasRenderableContent: Signal<boolean>;
  readonly downloadFilename: Signal<string>;
  readonly dialogAriaLabel: Signal<string>;

  constructor(private readonly config: LightboxMediaStateConfig) {
    this.validVideos = computed<readonly LaunchEmbedMediaItem[]>(() =>
      this.config.videos().filter((item) => isAllowedMediaEmbedUrl(item.url)),
    );

    this.validTour360 = computed<LaunchEmbedMediaItem | null>(() => {
      const candidate = this.config.tour360();
      return candidate && isAllowedMediaEmbedUrl(candidate.url) ? candidate : null;
    });

    this.hasVideos = computed(() => this.validVideos().length > 0);
    this.hasTour360 = computed(() => this.validTour360() !== null);
    this.hasEmbeds = computed(() => this.hasVideos() || this.hasTour360());

    this.activeMode = linkedSignal<
      {
        isOpen: boolean;
        initialMode: LaunchMediaMode;
        hasVideos: boolean;
        hasTour360: boolean;
      },
      LaunchMediaMode
    >({
      source: () => ({
        isOpen: this.config.isOpen(),
        initialMode: this.config.initialMode(),
        hasVideos: this.hasVideos(),
        hasTour360: this.hasTour360(),
      }),
      computation: (source, previous) => {
        if (!source.isOpen) return previous?.value ?? 'photos';
        if (source.initialMode === 'video' && source.hasVideos) return 'video';
        if (source.initialMode === 'tour360' && source.hasTour360) return 'tour360';
        return 'photos';
      },
    });

    this.selectedCategory = linkedSignal<
      { isOpen: boolean; initialCategory: LaunchMediaCategoryFilter },
      LaunchMediaCategoryFilter
    >({
      source: () => ({
        isOpen: this.config.isOpen(),
        initialCategory: this.config.initialCategory(),
      }),
      computation: (source, previous) =>
        source.isOpen ? source.initialCategory : (previous?.value ?? 'all'),
    });

    this.activeVideoIndex = linkedSignal<{ isOpen: boolean; mode: LaunchMediaMode }, number>({
      source: () => ({ isOpen: this.config.isOpen(), mode: this.activeMode() }),
      computation: () => 0,
    });

    this.iframeActivated = linkedSignal<
      { isOpen: boolean; mode: LaunchMediaMode; videoIndex: number },
      boolean
    >({
      source: () => ({
        isOpen: this.config.isOpen(),
        mode: this.activeMode(),
        videoIndex: this.activeVideoIndex(),
      }),
      computation: () => false,
    });

    this.categoryOptions = computed<readonly GalleryCategoryOption[]>(() =>
      buildGalleryCategoryOptions(this.config.images()),
    );

    this.showCategoryChips = computed(
      () =>
        this.config.enableCategories() &&
        this.activeMode() === 'photos' &&
        this.categoryOptions().length > 2,
    );

    this.filteredImages = computed<readonly LaunchMediaItem[]>(() => {
      const list = this.config.images();
      if (!this.config.enableCategories()) return list;
      const category = this.selectedCategory();
      if (category === 'all') return list;
      const matching = list.filter((media) => media.category === category);
      return matching.length > 0 ? matching : list;
    });

    this.currentIndex = linkedSignal<
      {
        isOpen: boolean;
        initialIndex: number;
        category: LaunchMediaCategoryFilter;
        total: number;
      },
      number
    >({
      source: () => ({
        isOpen: this.config.isOpen(),
        initialIndex: this.config.initialIndex(),
        category: this.selectedCategory(),
        total: this.filteredImages().length,
      }),
      computation: (source, previous) => {
        if (!source.isOpen) {
          return previous ? clampLightboxIndex(previous.value, source.total) : 0;
        }
        if (previous && previous.source.isOpen && previous.source.category !== source.category) {
          return 0;
        }
        return clampLightboxIndex(source.initialIndex, source.total);
      },
    });

    this.totalImages = computed(() => this.filteredImages().length);
    this.hasMultiple = computed(() => this.totalImages() > 1);

    this.activeEmbed = computed<LaunchEmbedMediaItem | null>(() => {
      const mode = this.activeMode();
      if (mode === 'video') {
        const list = this.validVideos();
        if (list.length === 0) return null;
        return list[clampLightboxIndex(this.activeVideoIndex(), list.length)] ?? null;
      }
      return mode === 'tour360' ? this.validTour360() : null;
    });

    this.activeEmbedSafeUrl = computed<SafeResourceUrl | null>(() => {
      if (!this.iframeActivated()) return null;
      const embed = this.activeEmbed();
      if (!embed || !isAllowedMediaEmbedUrl(embed.url)) return null;
      return this.config.sanitizer.bypassSecurityTrustResourceUrl(embed.url);
    });

    this.fallbackPosterUrl = computed<string | null>(() => this.config.images()[0]?.url ?? null);

    this.currentImage = computed<LaunchMediaItem | null>(() => {
      const list = this.filteredImages();
      if (list.length === 0) return null;
      return list[clampLightboxIndex(this.currentIndex(), list.length)] ?? null;
    });

    this.hasRenderableContent = computed(() =>
      this.activeMode() === 'photos' ? this.currentImage() !== null : this.activeEmbed() !== null,
    );

    this.downloadFilename = computed(() => {
      const media = this.currentImage();
      return media ? buildDownloadFilename(media.alt, media.url, 'imagem') : 'imagem';
    });

    this.dialogAriaLabel = computed(() => {
      const mode = this.activeMode();
      if (mode === 'video') {
        const title = this.activeEmbed()?.title;
        return title ? `Vídeo do empreendimento: ${title}` : 'Vídeo do empreendimento';
      }
      if (mode === 'tour360') {
        const title = this.activeEmbed()?.title;
        return title ? `Tour 360°: ${title}` : 'Tour 360° do empreendimento';
      }
      const alt = this.currentImage()?.alt;
      return alt ? `Galeria de imagens: ${alt}` : 'Galeria de imagens';
    });
  }

  selectMode(mode: LaunchMediaMode): void {
    if (mode === 'video' && !this.hasVideos()) return;
    if (mode === 'tour360' && !this.hasTour360()) return;
    this.activeMode.set(mode);
  }

  selectVideo(index: number): void {
    const total = this.validVideos().length;
    if (total === 0) return;
    this.activeVideoIndex.set(clampLightboxIndex(index, total));
  }

  stepVideo(delta: number): void {
    const total = this.validVideos().length;
    if (total <= 1) return;
    this.activeVideoIndex.update((index) => (index + delta + total) % total);
  }

  activateEmbed(): void {
    const embed = this.activeEmbed();
    if (!embed || !isAllowedMediaEmbedUrl(embed.url)) return;
    this.iframeActivated.set(true);
  }
}
