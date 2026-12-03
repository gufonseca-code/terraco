import {
  Directive,
  ElementRef,
  afterNextRender,
  inject,
  input,
  linkedSignal,
} from '@angular/core';

/**
 * Tracks image load/error state on `<img>` elements (including SSR-cached images
 * via `complete && naturalWidth > 0`) to drive skeleton placeholders cleanly.
 */
@Directive({
  selector: 'img[appImageLoaded]',
  exportAs: 'appImageLoaded',
  host: {
    '(load)': 'markLoaded()',
    '(error)': 'markLoaded()',
  },
})
export class ImageLoadedDirective {
  private readonly el = inject<ElementRef<HTMLImageElement>>(ElementRef);

  readonly resetKey = input<string | null | undefined>(undefined, {
    alias: 'appImageLoadedKey',
  });

  readonly loaded = linkedSignal({
    source: this.resetKey,
    computation: () => {
      const img = this.el.nativeElement;
      return Boolean(img?.complete && img.naturalWidth > 0);
    },
  });

  constructor() {
    afterNextRender(() => {
      const img = this.el.nativeElement;
      if (img.complete && img.naturalWidth > 0) {
        this.loaded.set(true);
      }
    });
  }

  markLoaded(): void {
    this.loaded.set(true);
  }
}
