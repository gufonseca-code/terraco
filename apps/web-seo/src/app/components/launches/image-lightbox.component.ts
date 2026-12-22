import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { LaunchMediaItem } from '../../core';
import {
  closeModalDialog,
  isPointerOutsideElement,
  openModalDialog,
  resolveFallbackLandmark,
  restoreDialogFocus,
  supportsDialogClosedBy,
} from '../shared/dialog.utils';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.5;
const DOUBLE_TAP_ZOOM = 2;
const PAN_STEP_PX = 64;
const SWIPE_THRESHOLD_PX = 48;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_MAX_DIST_PX = 32;

@Component({
  selector: 'app-image-lightbox',
  imports: [M3ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- Backdrop click dismissal on native <dialog>; keyboard users dismiss via Escape or the close button. -->
    <dialog
      #dialogRef
      closedby="any"
      data-focus-surface="dark"
      [attr.aria-label]="dialogAriaLabel()"
      (close)="onDialogClose()"
      (click)="onDialogClick($event)"
      (pointerdown)="onDialogPointerDown($event)"
      (pointerup)="onDialogPointerUp($event)"
      class="terraco-lightbox-dialog m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 text-ink-inverse open:flex open:flex-col open:items-center open:justify-between open:px-2 open:py-3 sm:open:p-6"
    >
      @if (isOpen() && currentImage(); as media) {
        <div class="flex w-full max-w-5xl shrink-0 items-center justify-between gap-4 px-1 sm:px-0">
          <p class="text-sm font-normal text-ink-inverse/85 tabular-nums" aria-live="polite">
            {{ currentIndex() + 1 }} / {{ totalImages() }}
          </p>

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

        <div
          #stageRef
          data-testid="lightbox-stage"
          (pointerdown)="onStagePointerDown($event)"
          (pointermove)="onStagePointerMove($event)"
          (pointerup)="onStagePointerUp($event)"
          (pointercancel)="onStagePointerCancel($event)"
          [class]="
            isZoomed()
              ? 'relative my-2 flex min-h-0 w-full max-w-5xl flex-1 touch-none select-none items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing sm:my-4'
              : 'relative my-2 flex min-h-0 w-full max-w-5xl flex-1 touch-none select-none items-center justify-center overflow-hidden sm:my-4'
          "
        >
          @if (hasMultiple()) {
            <button
              type="button"
              appM3Button
              variant="icon"
              (click)="previous()"
              aria-label="Imagem anterior"
              class="absolute left-2 z-10 hidden min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/70 text-ink-inverse hover:border-ink-inverse/45 hover:bg-ink sm:inline-flex"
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
            #figureRef
            class="flex max-h-full max-w-full flex-col items-center justify-center px-0 sm:px-16"
          >
            @if (hasImageError()) {
              <div
                role="alert"
                data-testid="lightbox-error"
                class="flex w-full max-w-md flex-col items-center rounded-2xl border border-ink-inverse/10 bg-ink/95 px-8 py-10 text-center shadow-floating sm:py-12"
              >
                <div
                  class="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-ink-inverse/10 bg-ink-inverse/5 text-ink-inverse/60"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-7 w-7"
                  >
                    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="M21 15l-5-5L5 21" />
                    <line x1="2" x2="22" y1="2" y2="22" />
                  </svg>
                </div>

                <p class="text-base font-medium tracking-tight text-ink-inverse/95">
                  Não foi possível carregar a imagem.
                </p>
                <p class="mt-2 text-sm leading-relaxed text-ink-inverse/60">
                  Verifique sua conexão e tente novamente.
                </p>

                <button
                  type="button"
                  appM3Button
                  variant="tonal"
                  data-testid="lightbox-retry"
                  (click)="retryImageLoad()"
                  class="mt-7 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-ink-inverse px-5 py-2.5 text-sm font-medium text-ink shadow-xs hover:bg-ink-inverse/90"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-4 w-4"
                  >
                    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                    <polyline points="21 3 21 9 15 9" />
                  </svg>
                  <span>Tentar novamente</span>
                </button>
              </div>
            } @else {
              <img
                #imageRef
                data-testid="lightbox-image"
                [src]="currentImageSrc()"
                [alt]="media.alt"
                [attr.width]="media.width ?? null"
                [attr.height]="media.height ?? null"
                decoding="async"
                draggable="false"
                (load)="onImageLoad(media.url)"
                (error)="onImageError(media.url)"
                [style.transform]="imageTransform()"
                [class]="imageClasses()"
              />
            }
          </figure>

          @if (isImageLoading()) {
            <div
              role="status"
              aria-label="Carregando imagem"
              data-testid="lightbox-loading"
              class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            >
              <span
                class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-ink-inverse/20 bg-ink/75 backdrop-blur-xs"
              >
                <span
                  aria-hidden="true"
                  class="h-5 w-5 animate-spin rounded-full border-2 border-ink-inverse/30 border-t-ink-inverse motion-reduce:animate-none"
                ></span>
              </span>
            </div>
          }

          @if (hasMultiple()) {
            <button
              type="button"
              appM3Button
              variant="icon"
              (click)="next()"
              aria-label="Próxima imagem"
              class="absolute right-2 z-10 hidden min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/70 text-ink-inverse hover:border-ink-inverse/45 hover:bg-ink sm:inline-flex"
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
        </div>

        <div class="flex w-full max-w-2xl shrink-0 flex-col items-center gap-2.5 text-center">
          @if (media.alt) {
            <p
              class="line-clamp-2 px-2 text-xs font-normal leading-[1.45] text-ink-inverse/90 sm:text-sm"
            >
              {{ media.alt }}
            </p>
          }

          <p
            class="sr-only"
            aria-live="polite"
            aria-atomic="true"
            data-testid="lightbox-zoom-status"
          >
            {{ zoomStatusAnnouncement() }}
          </p>

          <div class="flex flex-wrap items-center justify-center gap-2">
            <div
              role="toolbar"
              aria-label="Controles da galeria"
              data-testid="lightbox-toolbar"
              class="inline-flex items-center gap-1 rounded-full border border-ink-inverse/20 bg-ink/80 p-1 backdrop-blur-xs"
            >
              @if (hasMultiple()) {
                <button
                  type="button"
                  appM3Button
                  variant="icon"
                  (click)="previous()"
                  aria-label="Imagem anterior"
                  class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15 sm:hidden"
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

              <button
                type="button"
                appM3Button
                variant="icon"
                (click)="zoomOut()"
                [disabled]="!canZoomOut()"
                aria-label="Diminuir zoom"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15 disabled:cursor-not-allowed disabled:opacity-40"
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
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.3-4.3" />
                  <path d="M8 11h6" />
                </svg>
              </button>

              <button
                #zoomResetButton
                type="button"
                appM3Button
                variant="icon"
                (click)="resetZoom()"
                [disabled]="hasImageError()"
                [attr.aria-label]="zoomResetAriaLabel()"
                data-testid="lightbox-zoom-reset"
                class="inline-flex min-h-[44px] min-w-[52px] items-center justify-center px-2 text-xs font-medium text-ink-inverse tabular-nums hover:bg-ink-inverse/15 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {{ zoomPercent() }}%
              </button>

              <button
                type="button"
                appM3Button
                variant="icon"
                (click)="zoomIn()"
                [disabled]="!canZoomIn()"
                aria-label="Aumentar zoom"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15 disabled:cursor-not-allowed disabled:opacity-40"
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
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.3-4.3" />
                  <path d="M11 8v6" />
                  <path d="M8 11h6" />
                </svg>
              </button>

              @if (hasMultiple()) {
                <button
                  type="button"
                  appM3Button
                  variant="icon"
                  (click)="next()"
                  aria-label="Próxima imagem"
                  class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15 sm:hidden"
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
            </div>

            @if (isZoomed()) {
              <div
                #panControlsRef
                role="group"
                aria-label="Mover imagem ampliada"
                data-testid="lightbox-pan-controls"
                class="inline-flex items-center gap-1 rounded-full border border-ink-inverse/20 bg-ink/80 p-1 backdrop-blur-xs"
              >
                <button
                  type="button"
                  appM3Button
                  variant="icon"
                  (click)="panBy(panStepPx, 0)"
                  aria-label="Mover para a esquerda"
                  class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15"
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
                    <path d="m12 19-7-7 7-7" />
                    <path d="M19 12H5" />
                  </svg>
                </button>

                <button
                  type="button"
                  appM3Button
                  variant="icon"
                  (click)="panBy(0, panStepPx)"
                  aria-label="Mover para cima"
                  class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15"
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
                    <path d="m5 12 7-7 7 7" />
                    <path d="M12 19V5" />
                  </svg>
                </button>

                <button
                  type="button"
                  appM3Button
                  variant="icon"
                  (click)="panBy(0, -panStepPx)"
                  aria-label="Mover para baixo"
                  class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15"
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
                    <path d="M12 5v14" />
                    <path d="m19 12-7 7-7-7" />
                  </svg>
                </button>

                <button
                  type="button"
                  appM3Button
                  variant="icon"
                  (click)="panBy(-panStepPx, 0)"
                  aria-label="Mover para a direita"
                  class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-inverse hover:bg-ink-inverse/15"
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
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </button>
              </div>
            }
          </div>
        </div>
      }
    </dialog>
  `,
})
export class ImageLightboxComponent {
  readonly images = input.required<readonly LaunchMediaItem[]>();
  readonly initialIndex = input<number>(0);
  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();
  readonly indexChange = output<number>();

  readonly currentIndex = linkedSignal<
    { isOpen: boolean; initialIndex: number; total: number },
    number
  >({
    source: () => ({
      isOpen: this.isOpen(),
      initialIndex: this.initialIndex(),
      total: this.images().length,
    }),
    computation: (source, previous) => {
      if (!source.isOpen) {
        return previous ? this.clampIndex(previous.value, source.total) : 0;
      }
      return this.clampIndex(source.initialIndex, source.total);
    },
  });

  readonly zoomScale = signal<number>(MIN_ZOOM);
  readonly panX = signal<number>(0);
  readonly panY = signal<number>(0);
  readonly swipeOffsetX = signal<number>(0);
  readonly isDragging = signal<boolean>(false);

  readonly panStepPx = PAN_STEP_PX;

  private readonly document = inject(DOCUMENT);
  private readonly loadedUrl = signal<string | null>(null);
  private readonly failedUrl = signal<string | null>(null);
  private readonly retryNonce = signal<number>(0);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly zoomResetButtonRef = viewChild<ElementRef<HTMLButtonElement>>('zoomResetButton');
  private readonly panControlsRef = viewChild<ElementRef<HTMLDivElement>>('panControlsRef');
  private readonly stageRef = viewChild<ElementRef<HTMLDivElement>>('stageRef');
  private readonly figureRef = viewChild<ElementRef<HTMLElement>>('figureRef');
  private readonly imageRef = viewChild<ElementRef<HTMLImageElement>>('imageRef');

  readonly totalImages = computed(() => this.images().length);
  readonly hasMultiple = computed(() => this.totalImages() > 1);

  readonly currentImage = computed<LaunchMediaItem | null>(() => {
    const list = this.images();
    if (list.length === 0) return null;
    const idx = this.clampIndex(this.currentIndex(), list.length);
    return list[idx] ?? null;
  });

  readonly currentImageSrc = computed<string | null>(() => {
    const url = this.currentImage()?.url;
    if (!url) return null;
    const nonce = this.retryNonce();
    if (nonce === 0) {
      return url;
    }
    const hashIndex = url.indexOf('#');
    const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
    const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
    const separator = base.includes('?') ? '&' : '?';
    return `${base}${separator}retry=${nonce}${hash}`;
  });

  readonly hasImageError = computed(() => {
    const url = this.currentImage()?.url;
    return this.isOpen() && !!url && this.failedUrl() === url;
  });

  readonly isImageLoading = computed(() => {
    const url = this.currentImage()?.url;
    return this.isOpen() && !!url && this.loadedUrl() !== url && this.failedUrl() !== url;
  });

  readonly isZoomed = computed(() => this.zoomScale() > MIN_ZOOM);
  readonly canZoomIn = computed(() => !this.hasImageError() && this.zoomScale() < MAX_ZOOM);
  readonly canZoomOut = computed(() => !this.hasImageError() && this.zoomScale() > MIN_ZOOM);
  readonly zoomPercent = computed(() => Math.round(this.zoomScale() * 100));
  readonly zoomResetAriaLabel = computed(() => `${this.zoomPercent()}%, redefinir zoom`);

  readonly imageTransform = computed(() => {
    const scale = this.zoomScale();
    if (scale > MIN_ZOOM) {
      return `translate3d(${this.panX()}px, ${this.panY()}px, 0) scale(${scale})`;
    }
    const swipeX = this.swipeOffsetX();
    if (swipeX !== 0) {
      return `translate3d(${swipeX}px, 0, 0)`;
    }
    return 'none';
  });

  readonly imageClasses = computed(() => {
    const transition = this.isDragging()
      ? 'transition-none'
      : 'transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none';
    const opacity = this.isImageLoading() ? 'opacity-60' : 'opacity-100';
    return `max-h-[70dvh] w-auto max-w-full rounded-md object-contain shadow-floating select-none sm:max-h-[72dvh] ${transition} ${opacity}`;
  });

  readonly dialogAriaLabel = computed(() => {
    const alt = this.currentImage()?.alt;
    return alt ? `Galeria de imagens: ${alt}` : 'Galeria de imagens';
  });

  readonly zoomStatusAnnouncement = computed(() => {
    if (!this.isOpen() || !this.isZoomed()) {
      return '';
    }
    const slideHint = this.hasMultiple() ? ' Use Page Up e Page Down para trocar de imagem.' : '';
    return `Zoom em ${this.zoomPercent()}%. Use as setas ou os botões de movimento para mover a imagem ampliada. Pressione Home ou 0 para redefinir o zoom.${slideHint}`;
  });

  private pressedOutsideDialog = false;
  private closeEmitted = false;
  private suppressNextBackdropClick = false;
  private returnFocusElement: HTMLElement | null = null;
  private shouldRestoreFocus = false;
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private dragStartX = 0;
  private dragStartY = 0;
  private panStartX = 0;
  private panStartY = 0;
  private hasMoved = false;
  private initialPinchDistance = 0;
  private initialPinchScale = MIN_ZOOM;
  private lastTapTime = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  constructor() {
    effect(() => {
      const open = this.isOpen();
      this.currentImage();
      if (open) {
        this.closeEmitted = false;
      }
      this.failedUrl.set(null);
      this.retryNonce.set(0);
      this.resetZoom();
    });

    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        if (!dialog) return;

        const media = this.currentImage();
        const shouldOpen = this.isOpen() && media !== null;
        if (shouldOpen) {
          if (!dialog.open) {
            const active = this.document.activeElement;
            this.returnFocusElement =
              active instanceof HTMLElement &&
              active !== this.document.body &&
              active !== this.document.documentElement &&
              !dialog.contains(active)
                ? active
                : null;
            this.shouldRestoreFocus = true;
          }
          openModalDialog(dialog, {
            initialFocus: this.closeButtonRef()?.nativeElement,
          });
        } else {
          closeModalDialog(dialog);
          this.restoreFocusAfterClose();
        }

        const img = this.imageRef()?.nativeElement;
        if (shouldOpen && media && img && img.complete && img.naturalWidth > 0) {
          if (this.loadedUrl() !== media.url) {
            this.loadedUrl.set(media.url);
          }
        }
      },
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.isOpen() || event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === 'PageUp') {
      event.preventDefault();
      this.previous();
      return;
    }

    if (event.key === 'PageDown') {
      event.preventDefault();
      this.next();
      return;
    }

    if (this.isZoomed()) {
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          this.panBy(PAN_STEP_PX, 0);
          return;
        case 'ArrowRight':
          event.preventDefault();
          this.panBy(-PAN_STEP_PX, 0);
          return;
        case 'ArrowUp':
          event.preventDefault();
          this.panBy(0, PAN_STEP_PX);
          return;
        case 'ArrowDown':
          event.preventDefault();
          this.panBy(0, -PAN_STEP_PX);
          return;
        case 'Home':
        case '0':
          event.preventDefault();
          this.resetZoom();
          return;
      }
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

  onImageLoad(url: string): void {
    if (this.currentImage()?.url === url) {
      this.failedUrl.set(null);
      this.loadedUrl.set(url);
    }
  }

  onImageError(url: string): void {
    if (this.currentImage()?.url === url) {
      if (this.loadedUrl() === url) {
        this.loadedUrl.set(null);
      }
      this.failedUrl.set(url);
      this.resetZoom();
    }
  }

  retryImageLoad(): void {
    const url = this.currentImage()?.url;
    if (!url) return;
    if (this.loadedUrl() === url) {
      this.loadedUrl.set(null);
    }
    this.failedUrl.set(null);
    this.retryNonce.update((nonce) => nonce + 1);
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
    this.emitClosedOnce();
  }

  onDialogClick(event: MouseEvent): void {
    if (this.suppressNextBackdropClick) {
      this.suppressNextBackdropClick = false;
      return;
    }
    const target = event.target;
    if (
      target === this.dialogRef()?.nativeElement ||
      target === this.stageRef()?.nativeElement ||
      target === this.figureRef()?.nativeElement
    ) {
      this.close();
    }
  }

  onStagePointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    if ((event.target as HTMLElement | null)?.closest('button')) {
      return;
    }

    const stage = this.stageRef()?.nativeElement;
    event.stopPropagation();
    stage?.setPointerCapture?.(event.pointerId);
    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.activePointers.size === 2) {
      this.initialPinchDistance = this.getPinchDistance();
      this.initialPinchScale = this.zoomScale();
      this.swipeOffsetX.set(0);
      this.hasMoved = true;
      this.isDragging.set(true);
    } else if (this.activePointers.size === 1) {
      this.dragStartX = event.clientX;
      this.dragStartY = event.clientY;
      this.panStartX = this.panX();
      this.panStartY = this.panY();
      this.hasMoved = false;
      this.isDragging.set(true);
    }
  }

  onStagePointerMove(event: PointerEvent): void {
    if (!this.activePointers.has(event.pointerId)) {
      return;
    }
    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.activePointers.size === 2) {
      const currentDist = this.getPinchDistance();
      if (this.initialPinchDistance > 0 && currentDist > 0) {
        const rawScale = this.initialPinchScale * (currentDist / this.initialPinchDistance);
        this.applyZoom(rawScale);
      }
      this.hasMoved = true;
      return;
    }

    if (this.activePointers.size === 1 && this.isDragging()) {
      const dx = event.clientX - this.dragStartX;
      const dy = event.clientY - this.dragStartY;
      if (Math.hypot(dx, dy) > 6) {
        this.hasMoved = true;
      }

      if (this.isZoomed()) {
        const clamped = this.clampPan(this.panStartX + dx, this.panStartY + dy, this.zoomScale());
        this.panX.set(clamped.x);
        this.panY.set(clamped.y);
      } else if (this.hasMultiple() && Math.abs(dx) > Math.abs(dy)) {
        this.swipeOffsetX.set(dx * 0.45);
      }
    }
  }

  onStagePointerUp(event: PointerEvent): void {
    this.finishPointer(event, false);
  }

  onStagePointerCancel(event: PointerEvent): void {
    this.finishPointer(event, true);
  }

  panBy(dx: number, dy: number): void {
    if (!this.isZoomed()) {
      return;
    }
    const clamped = this.clampPan(this.panX() + dx, this.panY() + dy, this.zoomScale());
    this.panX.set(clamped.x);
    this.panY.set(clamped.y);
  }

  zoomIn(): void {
    this.applyZoom(this.zoomScale() + ZOOM_STEP);
  }

  zoomOut(): void {
    this.applyZoom(this.zoomScale() - ZOOM_STEP);
  }

  resetZoom(): void {
    this.restoreFocusFromPanControls();
    this.zoomScale.set(MIN_ZOOM);
    this.panX.set(0);
    this.panY.set(0);
    this.swipeOffsetX.set(0);
    this.isDragging.set(false);
    this.activePointers.clear();
  }

  previous(): void {
    const total = this.totalImages();
    if (total <= 1) return;
    const nextIndex = (this.currentIndex() - 1 + total) % total;
    this.currentIndex.set(nextIndex);
    this.resetZoom();
    this.indexChange.emit(nextIndex);
  }

  next(): void {
    const total = this.totalImages();
    if (total <= 1) return;
    const nextIndex = (this.currentIndex() + 1) % total;
    this.currentIndex.set(nextIndex);
    this.resetZoom();
    this.indexChange.emit(nextIndex);
  }

  close(): void {
    closeModalDialog(this.dialogRef()?.nativeElement);
    this.emitClosedOnce();
  }

  private finishPointer(event: PointerEvent, cancelled: boolean): void {
    if (!this.activePointers.has(event.pointerId)) {
      return;
    }

    const stage = this.stageRef()?.nativeElement;
    if (stage?.hasPointerCapture?.(event.pointerId)) {
      stage.releasePointerCapture?.(event.pointerId);
    }
    this.activePointers.delete(event.pointerId);

    if (this.activePointers.size === 1) {
      const remaining = Array.from(this.activePointers.values())[0];
      if (remaining) {
        this.dragStartX = remaining.x;
        this.dragStartY = remaining.y;
        this.panStartX = this.panX();
        this.panStartY = this.panY();
      }
      return;
    }

    this.isDragging.set(false);
    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;

    if (this.hasMoved) {
      this.suppressNextBackdropClick = true;
      if (
        !cancelled &&
        !this.isZoomed() &&
        this.hasMultiple() &&
        Math.abs(dx) >= SWIPE_THRESHOLD_PX &&
        Math.abs(dx) > Math.abs(dy) * 1.2
      ) {
        if (dx < 0) {
          this.next();
        } else {
          this.previous();
        }
      }
    } else if (!cancelled && event.target === this.imageRef()?.nativeElement) {
      const now = Date.now();
      const withinWindow = now - this.lastTapTime <= DOUBLE_TAP_MS;
      const withinDist =
        Math.hypot(event.clientX - this.lastTapX, event.clientY - this.lastTapY) <=
        DOUBLE_TAP_MAX_DIST_PX;

      if (withinWindow && withinDist) {
        if (this.isZoomed()) {
          this.resetZoom();
        } else {
          this.applyZoom(DOUBLE_TAP_ZOOM);
        }
        this.lastTapTime = 0;
      } else {
        this.lastTapTime = now;
        this.lastTapX = event.clientX;
        this.lastTapY = event.clientY;
      }
    }

    this.swipeOffsetX.set(0);
    this.hasMoved = false;
  }

  private applyZoom(rawScale: number): void {
    if (this.hasImageError()) {
      return;
    }
    const nextScale = Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rawScale)) * 100) / 100;
    if (nextScale <= MIN_ZOOM + 0.01) {
      this.zoomScale.set(MIN_ZOOM);
      this.panX.set(0);
      this.panY.set(0);
      return;
    }

    this.zoomScale.set(nextScale);
    const clamped = this.clampPan(this.panX(), this.panY(), nextScale);
    this.panX.set(clamped.x);
    this.panY.set(clamped.y);
  }

  private clampPan(x: number, y: number, scale: number): { x: number; y: number } {
    const img = this.imageRef()?.nativeElement;
    const baseWidth = img?.offsetWidth || 320;
    const baseHeight = img?.offsetHeight || 320;
    const maxPanX = Math.max(0, (baseWidth * (scale - 1)) / 2);
    const maxPanY = Math.max(0, (baseHeight * (scale - 1)) / 2);
    return {
      x: Math.min(maxPanX, Math.max(-maxPanX, x)),
      y: Math.min(maxPanY, Math.max(-maxPanY, y)),
    };
  }

  private getPinchDistance(): number {
    const points = Array.from(this.activePointers.values());
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  private emitClosedOnce(): void {
    if (this.closeEmitted || !this.isOpen()) {
      return;
    }
    this.closeEmitted = true;
    this.resetZoom();
    this.restoreFocusAfterClose();
    this.closed.emit();
  }

  private restoreFocusAfterClose(): void {
    if (!this.shouldRestoreFocus) {
      return;
    }
    this.shouldRestoreFocus = false;
    restoreDialogFocus(this.returnFocusElement, resolveFallbackLandmark(this.document));
    this.returnFocusElement = null;
  }

  private restoreFocusFromPanControls(): void {
    if (typeof document === 'undefined') {
      return;
    }
    const panControls = untracked(() => this.panControlsRef()?.nativeElement);
    const active = document.activeElement;
    if (panControls && active && panControls.contains(active)) {
      untracked(() => this.zoomResetButtonRef()?.nativeElement)?.focus();
    }
  }

  private clampIndex(index: number, length: number): number {
    if (length <= 0) return 0;
    if (!Number.isFinite(index) || index < 0) return 0;
    if (index >= length) return length - 1;
    return Math.floor(index);
  }
}
