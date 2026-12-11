import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { buildDownloadFilename, type LaunchMediaItem } from '../../core';
import {
  captureActiveElement,
  getPageFocusFallback,
  hasActiveCssTransition,
  restoreFocus,
} from '../shared/dialog.utils';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { LightboxGestureController } from './image-lightbox.gestures';

const KEYBOARD_PAN_STEP_PX = 48;
let nextLightboxCaptionId = 0;

@Component({
  selector: 'app-image-lightbox',
  imports: [DialogBackdropDismissDirective, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
  templateUrl: './image-lightbox.component.html',
})
export class ImageLightboxComponent {
  private readonly destroyRef = inject(DestroyRef);

  readonly images = input.required<readonly LaunchMediaItem[]>();
  readonly initialIndex = input<number>(0);
  readonly isOpen = input<boolean>(false);
  readonly openerElement = input<HTMLElement | null>(null);
  readonly fallbackFocusTarget = input<HTMLElement | null>(null);
  readonly downloadLabel = input<string>('Baixar imagem');
  readonly closed = output<void>();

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

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly stageRef = viewChild<ElementRef<HTMLDivElement>>('stageRef');
  private readonly mediaStageRef = viewChild<ElementRef<HTMLElement>>('mediaStageRef');
  private readonly imageRef = viewChild<ElementRef<HTMLImageElement>>('imageRef');

  readonly captionId = `lightbox-caption-${++nextLightboxCaptionId}`;
  readonly slideAnnouncement = signal('');

  private readonly contentMounted = signal(false);
  readonly showContent = computed(() => this.isOpen() || this.contentMounted());

  private wasDialogOpen = false;
  private capturedOpener: HTMLElement | null = null;
  private exitCleanupTimer: ReturnType<typeof setTimeout> | null = null;

  readonly totalImages = computed(() => this.images().length);
  readonly hasMultiple = computed(() => this.totalImages() > 1);

  private readonly gestures = new LightboxGestureController({
    hasMultiple: () => this.hasMultiple(),
    getBaseDimensions: () => {
      const img = this.imageRef()?.nativeElement;
      return {
        width: img?.offsetWidth ?? 0,
        height: img?.offsetHeight ?? 0,
      };
    },
    onSwipeNext: () => this.next(),
    onSwipePrevious: () => this.previous(),
  });

  readonly scale = this.gestures.scale;
  readonly translateX = this.gestures.translateX;
  readonly translateY = this.gestures.translateY;
  readonly isGesturing = this.gestures.isGesturing;
  readonly isZoomed = this.gestures.isZoomed;
  readonly canZoomIn = this.gestures.canZoomIn;
  readonly canZoomOut = this.gestures.canZoomOut;
  readonly zoomLabel = this.gestures.zoomLabel;
  readonly zoomPercentLabel = computed(() => `${Math.round(this.scale() * 100)}%`);
  readonly imageTransform = this.gestures.transform;

  readonly imageClass = computed(() => {
    const cursorClass = this.isZoomed() ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in';
    const transitionClass = this.isGesturing()
      ? 'transition-none'
      : 'terraco-lightbox-media motion-reduce:transition-none';
    return `max-h-[66dvh] w-full max-w-full rounded-md object-contain shadow-floating will-change-transform sm:max-h-[72vh] sm:w-auto ${cursorClass} ${transitionClass}`;
  });

  readonly currentImage = computed<LaunchMediaItem | null>(() => {
    const list = this.images();
    if (list.length === 0) return null;
    const idx = this.clampIndex(this.currentIndex(), list.length);
    return list[idx] ?? null;
  });

  readonly downloadFilename = computed(() => {
    const media = this.currentImage();
    if (!media) return 'imagem';
    return buildDownloadFilename(media.alt, media.url, 'imagem');
  });

  readonly dialogAriaLabel = computed(() => {
    const alt = this.currentImage()?.alt;
    return alt ? `Galeria de imagens: ${alt}` : 'Galeria de imagens';
  });

  constructor() {
    effect(() => {
      this.currentIndex();
      const open = this.isOpen();
      this.gestures.reset();
      if (!open) {
        this.slideAnnouncement.set('');
      }
    });

    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        if (!dialog) return;

        const shouldOpen = this.isOpen() && this.currentImage() !== null;
        if (shouldOpen) {
          this.clearExitCleanupTimer();
          this.contentMounted.set(true);

          if (!this.wasDialogOpen) {
            this.capturedOpener = this.openerElement() ? null : captureActiveElement();
          }

          if (!dialog.open) {
            dialog.showModal();
          }
          this.wasDialogOpen = true;
          return;
        }

        if (dialog.open) {
          dialog.close();
        }

        if (this.wasDialogOpen) {
          this.wasDialogOpen = false;
          const opener = this.openerElement() ?? this.capturedOpener;
          this.capturedOpener = null;
          restoreFocus(opener, this.fallbackFocusTarget() ?? getPageFocusFallback());

          if (hasActiveCssTransition(dialog)) {
            this.scheduleExitCleanup();
          } else {
            this.contentMounted.set(false);
          }
        }
      },
    });

    this.destroyRef.onDestroy(() => {
      this.clearExitCleanupTimer();
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.isOpen()) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (this.isZoomed()) {
        this.gestures.panBy(KEYBOARD_PAN_STEP_PX, 0);
      } else {
        this.previous();
      }
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (this.isZoomed()) {
        this.gestures.panBy(-KEYBOARD_PAN_STEP_PX, 0);
      } else {
        this.next();
      }
    } else if (event.key === 'ArrowUp') {
      if (this.isZoomed()) {
        event.preventDefault();
        this.gestures.panBy(0, KEYBOARD_PAN_STEP_PX);
      }
    } else if (event.key === 'ArrowDown') {
      if (this.isZoomed()) {
        event.preventDefault();
        this.gestures.panBy(0, -KEYBOARD_PAN_STEP_PX);
      }
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      this.zoomIn();
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      this.zoomOut();
    } else if (event.key === '0') {
      event.preventDefault();
      this.resetZoom();
    }
  }

  protected readonly backdropTargets = computed(() => [
    this.dialogRef()?.nativeElement,
    this.stageRef()?.nativeElement,
  ]);

  onDialogClose(): void {
    this.gestures.reset();
    this.slideAnnouncement.set('');
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  onDialogTransitionEnd(event: TransitionEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog || event.target !== dialog || dialog.open || this.isOpen()) {
      return;
    }
    this.clearExitCleanupTimer();
    this.contentMounted.set(false);
  }

  previous(): void {
    const total = this.totalImages();
    if (total <= 1) return;
    this.gestures.reset();
    this.currentIndex.update((index) => (index - 1 + total) % total);
    this.announceCurrentSlide();
  }

  next(): void {
    const total = this.totalImages();
    if (total <= 1) return;
    this.gestures.reset();
    this.currentIndex.update((index) => (index + 1) % total);
    this.announceCurrentSlide();
  }

  zoomIn(): void {
    this.gestures.zoomIn();
  }

  zoomOut(): void {
    this.gestures.zoomOut();
  }

  resetZoom(): void {
    this.gestures.reset();
  }

  onStagePointerDown(event: PointerEvent): void {
    event.stopPropagation();
    this.gestures.onPointerDown(event, this.mediaStageRef()?.nativeElement);
  }

  onStagePointerMove(event: PointerEvent): void {
    this.gestures.onPointerMove(event);
  }

  onStagePointerUp(event: PointerEvent): void {
    event.stopPropagation();
    this.gestures.onPointerUp(event);
  }

  onStagePointerCancel(event: PointerEvent): void {
    this.gestures.onPointerCancel(event);
  }

  onStageWheel(event: WheelEvent): void {
    if (event.deltaY === 0) return;
    event.preventDefault();
    this.gestures.zoomByWheelDelta(event.deltaY, event.deltaMode);
  }

  close(): void {
    this.gestures.reset();
    this.slideAnnouncement.set('');
    this.dialogRef()?.nativeElement.close();
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  private announceCurrentSlide(): void {
    const total = this.totalImages();
    const media = this.currentImage();
    if (total <= 0 || !media) {
      return;
    }
    const position = `Imagem ${this.currentIndex() + 1} de ${total}`;
    const alt = media.alt.trim();
    this.slideAnnouncement.set(alt ? `${position}: ${alt}` : position);
  }

  private scheduleExitCleanup(): void {
    this.clearExitCleanupTimer();
    this.exitCleanupTimer = setTimeout(() => {
      this.exitCleanupTimer = null;
      if (!this.isOpen()) {
        this.contentMounted.set(false);
      }
    }, 450);
  }

  private clearExitCleanupTimer(): void {
    if (this.exitCleanupTimer !== null) {
      clearTimeout(this.exitCleanupTimer);
      this.exitCleanupTimer = null;
    }
  }

  private clampIndex(index: number, length: number): number {
    if (length <= 0) return 0;
    if (!Number.isFinite(index) || index < 0) return 0;
    if (index >= length) return length - 1;
    return Math.floor(index);
  }
}
