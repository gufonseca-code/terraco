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
  isEditableElement,
  restoreFocus,
} from '../shared/dialog.utils';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { LightboxGestureController } from './image-lightbox.gestures';

const KEYBOARD_PAN_STEP_PX = 48;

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
  private readonly panPadRef = viewChild<ElementRef<HTMLDivElement>>('panPadRef');
  private readonly imageRef = viewChild<ElementRef<HTMLImageElement>>('imageRef');

  private readonly contentMounted = signal(false);
  readonly showContent = computed(() => this.isOpen() || this.contentMounted());

  private wasDialogOpen = false;
  private wasZoomed = false;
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
  readonly canPanLeft = this.gestures.canPanLeft;
  readonly canPanRight = this.gestures.canPanRight;
  readonly canPanUp = this.gestures.canPanUp;
  readonly canPanDown = this.gestures.canPanDown;
  readonly zoomLabel = this.gestures.zoomLabel;
  readonly zoomPercentLabel = computed(() => `${Math.round(this.scale() * 100)}%`);
  readonly imageTransform = this.gestures.transform;

  readonly imageClass = computed(() => {
    const cursorClass = this.isZoomed() ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in';
    const transitionClass = this.isGesturing()
      ? 'transition-none'
      : 'terraco-lightbox-media motion-reduce:transition-none';
    return `max-h-[72dvh] w-full max-w-full rounded-md object-contain shadow-floating will-change-transform sm:max-h-[78vh] sm:w-auto ${cursorClass} ${transitionClass}`;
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
      this.isOpen();
      this.gestures.reset();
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
          const currentlyZoomed = this.isZoomed();
          if (
            this.wasZoomed &&
            !currentlyZoomed &&
            typeof document !== 'undefined' &&
            (!document.activeElement || !dialog.contains(document.activeElement))
          ) {
            this.mediaStageRef()?.nativeElement.focus({ preventScroll: true });
          }
          this.wasZoomed = currentlyZoomed;
          this.wasDialogOpen = true;
          return;
        }

        this.wasZoomed = false;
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
        this.panLeft();
      } else {
        this.previous();
      }
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (this.isZoomed()) {
        this.panRight();
      } else {
        this.next();
      }
    } else if (event.key === 'ArrowUp') {
      if (this.isZoomed()) {
        event.preventDefault();
        this.panUp();
      }
    } else if (event.key === 'ArrowDown') {
      if (this.isZoomed()) {
        event.preventDefault();
        this.panDown();
      }
    } else if (
      event.key === '+' ||
      event.key === '=' ||
      event.key === '-' ||
      event.key === '_' ||
      event.key === '0'
    ) {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const dialog = this.dialogRef()?.nativeElement;
      const active = typeof document !== 'undefined' ? document.activeElement : null;
      if (
        !dialog ||
        !(active instanceof Element) ||
        !dialog.contains(active) ||
        isEditableElement(active)
      ) {
        return;
      }
      event.preventDefault();
      if (event.key === '+' || event.key === '=') {
        this.zoomIn();
      } else if (event.key === '-' || event.key === '_') {
        this.zoomOut();
      } else {
        this.resetZoom();
      }
    }
  }

  protected readonly backdropTargets = computed(() => [
    this.dialogRef()?.nativeElement,
    this.stageRef()?.nativeElement,
  ]);

  onDialogClose(): void {
    this.gestures.reset();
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
    this.restoreFocusIfInPanPad();
    this.gestures.reset();
    this.currentIndex.update((index) => (index - 1 + total) % total);
  }

  next(): void {
    const total = this.totalImages();
    if (total <= 1) return;
    this.restoreFocusIfInPanPad();
    this.gestures.reset();
    this.currentIndex.update((index) => (index + 1) % total);
  }

  zoomIn(): void {
    this.gestures.zoomIn();
  }

  zoomOut(): void {
    this.gestures.zoomOut();
    if (!this.isZoomed()) {
      this.restoreFocusIfInPanPad();
    }
  }

  resetZoom(): void {
    this.restoreFocusIfInPanPad();
    this.gestures.reset();
  }

  panLeft(): void {
    this.gestures.panBy(KEYBOARD_PAN_STEP_PX, 0);
  }

  panRight(): void {
    this.gestures.panBy(-KEYBOARD_PAN_STEP_PX, 0);
  }

  panUp(): void {
    this.gestures.panBy(0, KEYBOARD_PAN_STEP_PX);
  }

  panDown(): void {
    this.gestures.panBy(0, -KEYBOARD_PAN_STEP_PX);
  }

  onPanControlPointerEvent(event: Event): void {
    event.stopPropagation();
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
    this.dialogRef()?.nativeElement.close();
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  private restoreFocusIfInPanPad(): void {
    if (!this.isOpen() || typeof document === 'undefined') return;
    const panPad = this.panPadRef()?.nativeElement;
    const active = document.activeElement;
    if (panPad && active instanceof Node && panPad.contains(active)) {
      this.mediaStageRef()?.nativeElement.focus({ preventScroll: true });
    }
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
