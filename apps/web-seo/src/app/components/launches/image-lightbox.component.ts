import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { type LaunchMediaItem, ToastService } from '../../core';
import { isPointerOutsideElement, supportsDialogClosedBy } from '../shared/dialog.utils';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';

@Component({
  selector: 'app-image-lightbox',
  imports: [M3ButtonDirective],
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
      @if (isOpen() && currentImage(); as media) {
        <div class="flex w-full max-w-5xl items-center justify-between gap-4">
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
          class="relative my-4 flex w-full max-w-5xl flex-1 items-center justify-center"
        >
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
        </div>

        <div class="w-full max-w-2xl text-center">
          @if (media.alt) {
            <p class="text-sm font-normal leading-[1.5] text-ink-inverse/90">
              {{ media.alt }}
            </p>
          }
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

  private readonly toastService = inject(ToastService);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogRef');
  private readonly stageRef = viewChild<ElementRef<HTMLDivElement>>('stageRef');

  readonly totalImages = computed(() => this.images().length);
  readonly hasMultiple = computed(() => this.totalImages() > 1);

  readonly currentImage = computed<LaunchMediaItem | null>(() => {
    const list = this.images();
    if (list.length === 0) return null;
    const idx = this.clampIndex(this.currentIndex(), list.length);
    return list[idx] ?? null;
  });

  readonly dialogAriaLabel = computed(() => {
    const alt = this.currentImage()?.alt;
    return alt ? `Galeria de imagens: ${alt}` : 'Galeria de imagens';
  });

  private pressedOutsideDialog = false;

  constructor() {
    afterRenderEffect({
      write: () => {
        const dialog = this.dialogRef()?.nativeElement;
        if (!dialog) return;

        const shouldOpen = this.isOpen() && this.currentImage() !== null;
        if (shouldOpen && !dialog.open) {
          dialog.showModal();
          this.toastService.promoteActiveToTopLayer();
        } else if (!shouldOpen && dialog.open) {
          dialog.close();
        }
      },
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.isOpen()) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.previous();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.next();
    }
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

  private clampIndex(index: number, length: number): number {
    if (length <= 0) return 0;
    if (!Number.isFinite(index) || index < 0) return 0;
    if (index >= length) return length - 1;
    return Math.floor(index);
  }
}
