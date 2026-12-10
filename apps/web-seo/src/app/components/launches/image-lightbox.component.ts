import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { LaunchMediaItem } from '../../core';
import {
  captureActiveElement,
  getPageFocusFallback,
  hasActiveCssTransition,
  restoreFocus,
} from '../shared/dialog.utils';
import { DialogBackdropDismissDirective } from '../shared/dialog-backdrop-dismiss.directive';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

@Component({
  selector: 'app-image-lightbox',
  imports: [DialogBackdropDismissDirective, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <dialog
      #dialogRef
      closedby="any"
      data-surface="dark"
      [attr.aria-label]="dialogAriaLabel()"
      (close)="onDialogClose()"
      (transitionend)="onDialogTransitionEnd($event)"
      (appDialogBackdropDismiss)="close()"
      [backdropTargets]="backdropTargets()"
      class="terraco-lightbox-dialog m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 text-ink-inverse open:flex open:flex-col open:items-center open:justify-between open:p-4 sm:open:p-6"
    >
      @if (showContent() && currentImage(); as media) {
        <div class="flex w-full max-w-5xl items-center justify-between gap-4">
          <p class="type-ui-label font-normal type-numeric text-ink-inverse/85" aria-live="polite">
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
            class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/60 px-3 type-ui-meta text-ink-inverse hover:border-ink-inverse/40 hover:bg-ink"
          >
            <app-icon name="close" svgClass="h-5 w-5" />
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
            class="flex max-h-full w-full max-w-full flex-col items-center justify-center sm:px-16"
          >
            <img
              [src]="media.url"
              [alt]="media.alt"
              [attr.width]="media.width ?? null"
              [attr.height]="media.height ?? null"
              decoding="async"
              class="max-h-[68vh] w-auto max-w-full rounded-md object-contain shadow-floating sm:max-h-[72vh]"
            />
          </figure>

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

        <div class="flex w-full max-w-2xl flex-col items-center gap-3 text-center">
          @if (media.alt) {
            <p class="type-ui-label font-normal leading-relaxed text-ink-inverse/90">
              {{ media.alt }}
            </p>
          }

          @if (hasMultiple()) {
            <div
              data-testid="lightbox-mobile-controls"
              class="flex items-center justify-center gap-4 sm:hidden"
            >
              <button
                type="button"
                appM3Button
                variant="icon"
                (click)="previous()"
                aria-label="Imagem anterior"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/70 text-ink-inverse hover:border-ink-inverse/45 hover:bg-ink"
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

              <button
                type="button"
                appM3Button
                variant="icon"
                (click)="next()"
                aria-label="Próxima imagem"
                class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-ink-inverse/20 bg-ink/70 text-ink-inverse hover:border-ink-inverse/45 hover:bg-ink"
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
            </div>
          }
        </div>
      }
    </dialog>
  `,
})
export class ImageLightboxComponent {
  private readonly destroyRef = inject(DestroyRef);

  readonly images = input.required<readonly LaunchMediaItem[]>();
  readonly initialIndex = input<number>(0);
  readonly isOpen = input<boolean>(false);
  readonly openerElement = input<HTMLElement | null>(null);
  readonly fallbackFocusTarget = input<HTMLElement | null>(null);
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

  private readonly contentMounted = signal(false);
  readonly showContent = computed(() => this.isOpen() || this.contentMounted());

  private wasDialogOpen = false;
  private capturedOpener: HTMLElement | null = null;
  private exitCleanupTimer: ReturnType<typeof setTimeout> | null = null;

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

  constructor() {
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
      this.previous();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.next();
    }
  }

  protected readonly backdropTargets = computed(() => [
    this.dialogRef()?.nativeElement,
    this.stageRef()?.nativeElement,
  ]);

  onDialogClose(): void {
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
