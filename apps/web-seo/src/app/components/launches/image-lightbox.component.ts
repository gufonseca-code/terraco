import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type {
  LaunchEmbedMediaItem,
  LaunchMediaCategoryFilter,
  LaunchMediaItem,
  LaunchMediaMode,
} from '../../core';
import { isPointerOutsideElement, supportsDialogClosedBy } from '../shared/dialog.utils';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { LightboxMediaState } from './image-lightbox.media';

@Component({
  selector: 'app-image-lightbox',
  imports: [M3ButtonDirective, M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <dialog
      #dialogRef
      closedby="any"
      [attr.aria-label]="dialogAriaLabel()"
      (close)="onDialogClose()"
      (click)="onDialogClick($event)"
      (pointerdown)="onDialogPointerDown($event)"
      (pointerup)="onDialogPointerUp($event)"
      class="terraco-lightbox-dialog m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 text-ink-inverse open:flex open:flex-col open:items-center open:justify-between open:p-4 sm:open:p-6"
    >
      @if (isOpen() && hasRenderableContent()) {
        <div class="flex w-full max-w-5xl flex-col gap-3">
          <div class="flex w-full items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-3">
              @if (activeMode() === 'photos' && currentImage()) {
                <p
                  data-testid="lightbox-photo-counter"
                  class="text-sm font-normal text-ink-inverse/85 tabular-nums"
                  aria-live="polite"
                >
                  {{ currentIndex() + 1 }} / {{ totalImages() }}
                </p>
              } @else if (activeEmbed(); as embed) {
                <p
                  data-testid="lightbox-embed-title"
                  class="text-sm font-medium text-ink-inverse/90"
                  aria-live="polite"
                >
                  {{ embed.title }}
                </p>
              }

              @if (hasEmbeds()) {
                <div
                  role="tablist"
                  aria-label="Modo de mídia"
                  class="inline-flex items-center gap-1 rounded-full border border-ink-inverse/20 bg-ink/70 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    [attr.aria-selected]="activeMode() === 'photos'"
                    data-testid="lightbox-mode-photos"
                    (click)="selectMode('photos')"
                    [class]="
                      activeMode() === 'photos'
                        ? 'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-surface px-3.5 py-1 text-[13px] font-semibold text-ink shadow-chip lg:min-h-[38px]'
                        : 'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-[13px] font-medium text-ink-inverse/85 hover:text-ink-inverse lg:min-h-[38px]'
                    "
                  >
                    <span>Fotos</span>
                  </button>

                  @if (hasVideos()) {
                    <button
                      type="button"
                      role="tab"
                      [attr.aria-selected]="activeMode() === 'video'"
                      data-testid="lightbox-mode-video"
                      (click)="selectMode('video')"
                      [class]="
                        activeMode() === 'video'
                          ? 'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-surface px-3.5 py-1 text-[13px] font-semibold text-ink shadow-chip lg:min-h-[38px]'
                          : 'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-[13px] font-medium text-ink-inverse/85 hover:text-ink-inverse lg:min-h-[38px]'
                      "
                    >
                      <span>Vídeo</span>
                    </button>
                  }

                  @if (hasTour360()) {
                    <button
                      type="button"
                      role="tab"
                      [attr.aria-selected]="activeMode() === 'tour360'"
                      data-testid="lightbox-mode-tour360"
                      (click)="selectMode('tour360')"
                      [class]="
                        activeMode() === 'tour360'
                          ? 'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-surface px-3.5 py-1 text-[13px] font-semibold text-ink shadow-chip lg:min-h-[38px]'
                          : 'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-[13px] font-medium text-ink-inverse/85 hover:text-ink-inverse lg:min-h-[38px]'
                      "
                    >
                      <span>Tour 360°</span>
                    </button>
                  }
                </div>
              }
            </div>

            <button
              #closeButton
              type="button"
              autofocus
              appM3Button
              variant="icon"
              (click)="close()"
              aria-label="Fechar galeria"
              class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/60 px-3 text-[13px] font-medium text-ink-inverse hover:border-ink-inverse/40 hover:bg-ink"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="h-5 w-5"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          @if (showCategoryChips()) {
            <div
              role="group"
              aria-label="Filtrar fotos por ambiente na galeria"
              data-testid="lightbox-category-chips"
              class="terraco-no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
            >
              @for (option of categoryOptions(); track option.id) {
                @let active = selectedCategory() === option.id;
                <button
                  type="button"
                  appM3Chip
                  tone="dark"
                  [active]="active"
                  (click)="selectCategory(option.id)"
                  [attr.aria-pressed]="active"
                  [attr.data-category]="option.id"
                  class="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3.5 py-1 text-[13px] lg:min-h-[38px]"
                >
                  <span>{{ option.label }}</span>
                  <span class="text-xs tabular-nums opacity-75">{{ option.count }}</span>
                </button>
              }
            </div>
          }
        </div>

        <div
          #stageRef
          class="relative my-4 flex w-full max-w-5xl flex-1 items-center justify-center"
        >
          @if (activeMode() === 'photos' && currentImage(); as media) {
            @if (hasMultiple()) {
              <button
                type="button"
                appM3Button
                variant="icon"
                (click)="previous()"
                aria-label="Imagem anterior"
                class="absolute left-0 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/70 text-ink-inverse hover:border-ink-inverse/45 hover:bg-ink sm:left-2"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="h-5 w-5"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
            }

            <figure
              class="flex max-h-full max-w-full flex-col items-center justify-center px-12 sm:px-16"
            >
              <img
                [src]="media.url"
                [alt]="media.alt"
                [attr.width]="media.width ?? null"
                [attr.height]="media.height ?? null"
                decoding="async"
                class="max-h-[72vh] w-auto max-w-full rounded-md object-contain shadow-floating"
              />
            </figure>

            @if (hasMultiple()) {
              <button
                type="button"
                appM3Button
                variant="icon"
                (click)="next()"
                aria-label="Próxima imagem"
                class="absolute right-0 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/70 text-ink-inverse hover:border-ink-inverse/45 hover:bg-ink sm:right-2"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="h-5 w-5"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            }
          } @else if (activeEmbed(); as embed) {
            <div class="flex w-full max-w-4xl flex-col gap-3" data-testid="lightbox-embed-stage">
              @if (activeMode() === 'video' && validVideos().length > 1) {
                <div
                  role="group"
                  aria-label="Selecionar vídeo"
                  class="flex flex-wrap items-center justify-center gap-2"
                >
                  @for (video of validVideos(); track video.url; let vIdx = $index) {
                    @let activeVideo = activeVideoIndex() === vIdx;
                    <button
                      type="button"
                      appM3Chip
                      tone="dark"
                      [active]="activeVideo"
                      (click)="selectVideo(vIdx)"
                      [attr.aria-pressed]="activeVideo"
                      class="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-1 text-[13px] lg:min-h-[38px]"
                    >
                      <span>{{ video.title }}</span>
                      @if (video.duration) {
                        <span class="text-xs tabular-nums opacity-75">{{ video.duration }}</span>
                      }
                    </button>
                  }
                </div>
              }

              <div
                class="relative aspect-video w-full overflow-hidden rounded-[20px] border border-ink-inverse/20 bg-ink shadow-floating"
              >
                @if (activeEmbedSafeUrl(); as safeUrl) {
                  <iframe
                    data-testid="lightbox-embed-iframe"
                    [src]="safeUrl"
                    [title]="embed.title"
                    sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                    loading="lazy"
                    referrerpolicy="strict-origin-when-cross-origin"
                    allow="fullscreen"
                    class="h-full w-full border-0"
                  ></iframe>
                } @else {
                  @let poster = embed.posterUrl || fallbackPosterUrl();
                  @if (poster) {
                    <img
                      [src]="poster"
                      [alt]="embed.posterAlt || embed.title"
                      decoding="async"
                      class="h-full w-full object-cover object-center opacity-75"
                    />
                  }
                  <div
                    class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/50 p-6 text-center"
                  >
                    <span
                      class="rounded-full bg-ink/80 px-3 py-1 text-xs font-medium text-ink-inverse"
                    >
                      Carregar ao clicar
                    </span>
                    <button
                      type="button"
                      appM3Button
                      variant="primary"
                      data-testid="lightbox-embed-activate-btn"
                      (click)="activateEmbed()"
                      class="inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-[14px] font-medium"
                    >
                      @if (activeMode() === 'tour360') {
                        <span>Iniciar tour 360°</span>
                      } @else {
                        <span>
                          Carregar vídeo
                          @if (embed.duration) {
                            <span class="tabular-nums"> · {{ embed.duration }}</span>
                          }
                        </span>
                      }
                    </button>
                  </div>
                }
              </div>
            </div>
          }
        </div>

        <div class="w-full max-w-2xl text-center">
          @if (activeMode() === 'photos' && currentImage()?.alt) {
            <p class="text-sm font-normal leading-[1.5] text-ink-inverse/90">
              {{ currentImage()!.alt }}
            </p>
          } @else if (activeEmbed(); as embed) {
            <p class="text-sm font-normal leading-[1.5] text-ink-inverse/85">
              {{ embed.posterAlt || embed.title }}
            </p>
          }
        </div>
      }
    </dialog>
  `,
})
export class ImageLightboxComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly images = input.required<readonly LaunchMediaItem[]>();
  readonly initialIndex = input<number>(0);
  readonly isOpen = input<boolean>(false);
  readonly enableCategories = input<boolean>(false);
  readonly initialCategory = input<LaunchMediaCategoryFilter>('all');
  readonly initialMode = input<LaunchMediaMode>('photos');
  readonly videos = input<readonly LaunchEmbedMediaItem[]>([]);
  readonly tour360 = input<LaunchEmbedMediaItem | null>(null);
  readonly closed = output<void>();

  private readonly media = new LightboxMediaState({
    isOpen: this.isOpen,
    images: this.images,
    initialIndex: this.initialIndex,
    enableCategories: this.enableCategories,
    initialCategory: this.initialCategory,
    initialMode: this.initialMode,
    videos: this.videos,
    tour360: this.tour360,
    sanitizer: this.sanitizer,
  });

  readonly validVideos = this.media.validVideos;
  readonly validTour360 = this.media.validTour360;
  readonly hasVideos = this.media.hasVideos;
  readonly hasTour360 = this.media.hasTour360;
  readonly hasEmbeds = this.media.hasEmbeds;
  readonly activeMode = this.media.activeMode;
  readonly selectedCategory = this.media.selectedCategory;
  readonly activeVideoIndex = this.media.activeVideoIndex;
  readonly iframeActivated = this.media.iframeActivated;
  readonly categoryOptions = this.media.categoryOptions;
  readonly showCategoryChips = this.media.showCategoryChips;
  readonly filteredImages = this.media.filteredImages;
  readonly currentIndex = this.media.currentIndex;
  readonly totalImages = this.media.totalImages;
  readonly hasMultiple = this.media.hasMultiple;
  readonly activeEmbed = this.media.activeEmbed;
  readonly activeEmbedSafeUrl = this.media.activeEmbedSafeUrl;
  readonly fallbackPosterUrl = this.media.fallbackPosterUrl;
  readonly currentImage = this.media.currentImage;
  readonly hasRenderableContent = this.media.hasRenderableContent;
  readonly dialogAriaLabel = this.media.dialogAriaLabel;

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly stageRef = viewChild<ElementRef<HTMLDivElement>>('stageRef');

  private pressedOutsideDialog = false;

  constructor() {
    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        if (!dialog) return;

        const shouldOpen = this.isOpen() && this.hasRenderableContent();
        if (shouldOpen && !dialog.open) {
          dialog.showModal();
        } else if (!shouldOpen && dialog.open) {
          dialog.close();
        }
      },
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.isOpen()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }

    if (this.activeMode() === 'video') {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.media.stepVideo(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.media.stepVideo(1);
      }
      return;
    }

    if (this.activeMode() !== 'photos') {
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.previous();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.next();
    }
  }

  selectCategory(category: LaunchMediaCategoryFilter): void {
    this.selectedCategory.set(category);
  }

  selectMode(mode: LaunchMediaMode): void {
    this.media.selectMode(mode);
  }

  selectVideo(index: number): void {
    this.media.selectVideo(index);
  }

  activateEmbed(): void {
    this.media.activateEmbed();
  }

  onDialogPointerDown(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    this.pressedOutsideDialog = !!dialog && isPointerOutsideElement(event, dialog);
  }

  onDialogPointerUp(event: PointerEvent): void {
    if (supportsDialogClosedBy()) {
      return;
    }
    const dialog = this.dialogRef()?.nativeElement;
    if (this.pressedOutsideDialog && dialog && isPointerOutsideElement(event, dialog)) {
      this.close();
    }
    this.pressedOutsideDialog = false;
  }

  onDialogClose(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  onDialogClick(event: MouseEvent): void {
    const target = event.target;
    if (target === this.dialogRef()?.nativeElement || target === this.stageRef()?.nativeElement) {
      this.close();
    }
  }

  previous(): void {
    const total = this.totalImages();
    if (total <= 1) return;
    this.currentIndex.update((index) => (index - 1 + total) % total);
  }

  next(): void {
    const total = this.totalImages();
    if (total <= 1) return;
    this.currentIndex.update((index) => (index + 1) % total);
  }

  close(): void {
    this.dialogRef()?.nativeElement.close();
    if (this.isOpen()) {
      this.closed.emit();
    }
  }
}
