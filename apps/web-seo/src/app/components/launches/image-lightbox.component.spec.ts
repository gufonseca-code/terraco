import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { LaunchMediaItem } from '../../core';
import { ImageLightboxComponent } from './image-lightbox.component';

const MOCK_IMAGES: readonly LaunchMediaItem[] = [
  {
    url: '/images/lancamentos/prime-view/planta-tipo-49m2.webp',
    alt: 'Planta Tipo 49,38 m²',
    width: 491,
    height: 489,
  },
  {
    url: '/images/lancamentos/prime-view/planta-tipo-51m2.webp',
    alt: 'Planta Tipo 51,67 m²',
    width: 1400,
    height: 896,
  },
  {
    url: '/images/lancamentos/prime-view/planta-garden-56m2.webp',
    alt: 'Planta Garden 56,77 m²',
    width: 491,
    height: 465,
  },
];

function createPointerEvent(
  type: string,
  init: Partial<PointerEventInit> & { pointerId?: number; clientX?: number; clientY?: number },
): PointerEvent {
  if (typeof PointerEvent !== 'undefined') {
    return new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'touch',
      ...init,
    });
  }
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  }) as unknown as PointerEvent;
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'touch' });
  return event;
}

describe('ImageLightboxComponent', () => {
  let fixture: ComponentFixture<ImageLightboxComponent>;
  let component: ImageLightboxComponent;

  beforeEach(() => {
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        if (!this.hasAttribute('open')) return;
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      };
    }

    TestBed.configureTestingModule({
      imports: [ImageLightboxComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(ImageLightboxComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('images', MOCK_IMAGES);
    fixture.componentRef.setInput('initialIndex', 0);
    fixture.componentRef.setInput('isOpen', true);
  });

  it('emits closed exactly once when close() triggers native dialog close event', async () => {
    await fixture.whenStable();
    const onClosed = vi.fn();
    component.closed.subscribe(onClosed);

    component.close();
    await fixture.whenStable();

    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('emits closed again on a subsequent open and close cycle', async () => {
    await fixture.whenStable();
    const onClosed = vi.fn();
    component.closed.subscribe(onClosed);

    component.close();
    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    component.close();
    await fixture.whenStable();

    expect(onClosed).toHaveBeenCalledTimes(2);
  });

  it('emits indexChange and resets zoom when navigating to next and previous images', async () => {
    await fixture.whenStable();
    const emitted: number[] = [];
    component.indexChange.subscribe((idx) => emitted.push(idx));

    component.zoomIn();
    component.zoomIn();
    expect(component.zoomScale()).toBe(2);

    component.next();
    await fixture.whenStable();

    expect(component.currentIndex()).toBe(1);
    expect(emitted).toEqual([1]);
    expect(component.zoomScale()).toBe(1);

    component.previous();
    await fixture.whenStable();

    expect(component.currentIndex()).toBe(0);
    expect(emitted).toEqual([1, 0]);
  });

  it('clamps zoom between 1x and 2.5x and resets pan on resetZoom', async () => {
    await fixture.whenStable();

    component.zoomOut();
    expect(component.zoomScale()).toBe(1);

    component.zoomIn();
    component.zoomIn();
    component.zoomIn();
    component.zoomIn();
    expect(component.zoomScale()).toBe(2.5);
    expect(component.canZoomIn()).toBe(false);
    expect(component.zoomPercent()).toBe(250);

    component.resetZoom();
    expect(component.zoomScale()).toBe(1);
    expect(component.panX()).toBe(0);
    expect(component.panY()).toBe(0);
  });

  it('navigates on horizontal touch swipe at 1x zoom and pans when zoomed', async () => {
    await fixture.whenStable();
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-stage"]',
    ) as HTMLDivElement;

    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 1, clientX: 250, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointermove', { pointerId: 1, clientX: 160, clientY: 204 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 1, clientX: 160, clientY: 204 }),
    );
    await fixture.whenStable();

    expect(component.currentIndex()).toBe(1);

    // Zoom to 2x and drag to pan instead of swiping to another image
    component.zoomIn();
    component.zoomIn();
    await fixture.whenStable();

    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 2, clientX: 200, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointermove', { pointerId: 2, clientX: 245, clientY: 230 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 2, clientX: 245, clientY: 230 }),
    );
    await fixture.whenStable();

    expect(component.currentIndex()).toBe(1);
    expect(component.panX()).toBeGreaterThan(0);
    expect(component.panY()).toBeGreaterThan(0);
  });

  it('toggles 2x zoom on double-tap of the image', async () => {
    await fixture.whenStable();
    const img = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-image"]',
    ) as HTMLImageElement;

    img.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 1, clientX: 180, clientY: 180 }),
    );
    img.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 1, clientX: 180, clientY: 180 }),
    );
    img.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 2, clientX: 182, clientY: 182 }),
    );
    img.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 2, clientX: 182, clientY: 182 }),
    );
    await fixture.whenStable();

    expect(component.zoomScale()).toBe(2);

    img.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 3, clientX: 180, clientY: 180 }),
    );
    img.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 3, clientX: 180, clientY: 180 }),
    );
    img.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 4, clientX: 181, clientY: 181 }),
    );
    img.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 4, clientX: 181, clientY: 181 }),
    );
    await fixture.whenStable();

    expect(component.zoomScale()).toBe(1);
  });

  it('shows loading indicator until the active image finishes loading', async () => {
    await fixture.whenStable();

    expect(component.isImageLoading()).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-loading"]')).not.toBeNull();

    component.onImageLoad(MOCK_IMAGES[0].url);
    await fixture.whenStable();

    expect(component.isImageLoading()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-loading"]')).toBeNull();
  });

  it('updates lightbox-zoom-reset aria-label from 100% to 250% and back on reset', async () => {
    await fixture.whenStable();

    const zoomResetButton = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-zoom-reset"]',
    ) as HTMLButtonElement | null;
    expect(zoomResetButton).not.toBeNull();
    expect(zoomResetButton?.textContent?.trim()).toBe('100%');
    expect(zoomResetButton?.getAttribute('aria-label')).toBe('100%, redefinir zoom');

    component.zoomIn();
    component.zoomIn();
    component.zoomIn();
    component.zoomIn();
    await fixture.whenStable();

    expect(zoomResetButton?.textContent?.trim()).toBe('250%');
    expect(zoomResetButton?.getAttribute('aria-label')).toBe('250%, redefinir zoom');

    component.resetZoom();
    await fixture.whenStable();

    expect(zoomResetButton?.textContent?.trim()).toBe('100%');
    expect(zoomResetButton?.getAttribute('aria-label')).toBe('100%, redefinir zoom');
  });

  it('opts the native dialog into the dark focus surface context', async () => {
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog.terraco-lightbox-dialog');
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('data-focus-surface')).toBe('dark');
  });

  it('switches slides with ArrowLeft and ArrowRight at 100% zoom and hides pan controls', async () => {
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-pan-controls"]')).toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(0);
  });

  it('pans zoomed image with arrow keys, clamps to bounds, and keeps the active slide', async () => {
    await fixture.whenStable();

    component.zoomIn();
    component.zoomIn();
    await fixture.whenStable();
    expect(component.zoomScale()).toBe(2);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
    expect(component.currentIndex()).toBe(0);
    expect(component.panX()).toBe(-64);
    expect(component.panY()).toBe(0);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
    expect(component.panX()).toBe(0);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    expect(component.panY()).toBe(-64);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }));
    expect(component.panY()).toBe(0);

    // Repeated panning clamps to scaled image bounds (fallback 320px -> maxPan = 160px at 2x)
    for (let i = 0; i < 10; i++) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
    }
    expect(component.panX()).toBe(-160);
  });

  it('resets zoom and pan when pressing Home or 0 while zoomed', async () => {
    await fixture.whenStable();

    component.zoomIn();
    component.zoomIn();
    component.panBy(-64, -64);
    await fixture.whenStable();
    expect(component.zoomScale()).toBe(2);
    expect(component.panX()).toBe(-64);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', cancelable: true }));
    await fixture.whenStable();
    expect(component.zoomScale()).toBe(1);
    expect(component.panX()).toBe(0);
    expect(component.panY()).toBe(0);

    component.zoomIn();
    component.zoomIn();
    component.panBy(64, 64);
    await fixture.whenStable();
    expect(component.zoomScale()).toBe(2);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '0', cancelable: true }));
    await fixture.whenStable();
    expect(component.zoomScale()).toBe(1);
    expect(component.panX()).toBe(0);
    expect(component.panY()).toBe(0);
  });

  it('navigates slides with PageDown and PageUp at any zoom level', async () => {
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(1);

    component.zoomIn();
    component.zoomIn();
    await fixture.whenStable();
    expect(component.zoomScale()).toBe(2);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(2);
    expect(component.zoomScale()).toBe(1);

    component.zoomIn();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(1);
    expect(component.zoomScale()).toBe(1);
  });

  it('renders enabled directional pan buttons and polite status announcement when zoomed', async () => {
    await fixture.whenStable();

    const status = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-zoom-status"]',
    ) as HTMLParagraphElement;
    expect(status).not.toBeNull();
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent?.trim()).toBe('');

    component.zoomIn();
    component.zoomIn();
    await fixture.whenStable();

    expect(status.textContent).toContain('Zoom em 200%');

    const panGroup = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-pan-controls"]',
    ) as HTMLDivElement;
    expect(panGroup).not.toBeNull();
    expect(panGroup.getAttribute('role')).toBe('group');
    expect(panGroup.getAttribute('aria-label')).toBe('Mover imagem ampliada');

    const leftBtn = panGroup.querySelector(
      'button[aria-label="Mover para a esquerda"]',
    ) as HTMLButtonElement;
    const upBtn = panGroup.querySelector(
      'button[aria-label="Mover para cima"]',
    ) as HTMLButtonElement;
    const downBtn = panGroup.querySelector(
      'button[aria-label="Mover para baixo"]',
    ) as HTMLButtonElement;
    const rightBtn = panGroup.querySelector(
      'button[aria-label="Mover para a direita"]',
    ) as HTMLButtonElement;

    expect(leftBtn).not.toBeNull();
    expect(upBtn).not.toBeNull();
    expect(downBtn).not.toBeNull();
    expect(rightBtn).not.toBeNull();

    rightBtn.click();
    await fixture.whenStable();
    expect(component.panX()).toBe(-64);
    expect(rightBtn.disabled).toBe(false);

    leftBtn.click();
    await fixture.whenStable();
    expect(component.panX()).toBe(0);

    downBtn.click();
    await fixture.whenStable();
    expect(component.panY()).toBe(-64);

    upBtn.click();
    await fixture.whenStable();
    expect(component.panY()).toBe(0);

    // Buttons remain enabled even after hitting pan bounds to avoid focus loss
    for (let i = 0; i < 6; i++) {
      rightBtn.click();
    }
    await fixture.whenStable();
    expect(rightBtn.disabled).toBe(false);
  });

  it('shows inline error card, stops loading, disables zoom controls on image error, and clears error on slide navigation', async () => {
    await fixture.whenStable();

    const img = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-image"]',
    ) as HTMLImageElement;
    expect(img).not.toBeNull();

    img.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(component.hasImageError()).toBe(true);
    expect(component.isImageLoading()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-loading"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-image"]')).toBeNull();

    const errorCard = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-error"]',
    ) as HTMLElement | null;
    expect(errorCard).not.toBeNull();
    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorCard?.textContent).toContain('Não foi possível carregar a imagem.');

    const zoomInBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Aumentar zoom"]',
    ) as HTMLButtonElement;
    const zoomOutBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Diminuir zoom"]',
    ) as HTMLButtonElement;
    const zoomResetBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-zoom-reset"]',
    ) as HTMLButtonElement;
    expect(zoomInBtn.disabled).toBe(true);
    expect(zoomOutBtn.disabled).toBe(true);
    expect(zoomResetBtn.disabled).toBe(true);

    component.zoomIn();
    expect(component.zoomScale()).toBe(1);

    component.next();
    await fixture.whenStable();

    expect(component.currentIndex()).toBe(1);
    expect(component.hasImageError()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-error"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-image"]')).not.toBeNull();
  });

  it('retries failed image with a cache-busting query parameter and recovers on load', async () => {
    await fixture.whenStable();

    const initialImg = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-image"]',
    ) as HTMLImageElement;
    initialImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    const retryBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-retry"]',
    ) as HTMLButtonElement | null;
    expect(retryBtn).not.toBeNull();
    expect(retryBtn?.textContent).toContain('Tentar novamente');

    retryBtn?.click();
    await fixture.whenStable();

    expect(component.hasImageError()).toBe(false);
    expect(component.isImageLoading()).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-error"]')).toBeNull();

    const retriedImg = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-image"]',
    ) as HTMLImageElement | null;
    expect(retriedImg).not.toBeNull();
    expect(retriedImg?.getAttribute('src')).toBe(`${MOCK_IMAGES[0].url}?retry=1`);

    retriedImg?.dispatchEvent(new Event('load'));
    await fixture.whenStable();

    expect(component.isImageLoading()).toBe(false);
    expect(component.hasImageError()).toBe(false);
  });

  it('closes when clicking the figure gutter but suppresses backdrop click after dragging across figure', async () => {
    await fixture.whenStable();
    const onClosed = vi.fn();
    component.closed.subscribe(onClosed);

    const figure = fixture.nativeElement.querySelector('figure') as HTMLElement;
    expect(figure).not.toBeNull();

    // Dragging across <figure> should suppress the follow-up click
    figure.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 10, clientX: 240, clientY: 200 }),
    );
    figure.dispatchEvent(
      createPointerEvent('pointermove', { pointerId: 10, clientX: 210, clientY: 202 }),
    );
    figure.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 10, clientX: 210, clientY: 202 }),
    );
    figure.click();
    await fixture.whenStable();

    expect(onClosed).not.toHaveBeenCalled();

    // Direct click on <figure> gutter closes the lightbox
    figure.click();
    await fixture.whenStable();

    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('dismisses when clicking header or footer bar whitespace, but ignores clicks on image, caption, toolbar, pan controls, and error card', async () => {
    await fixture.whenStable();
    const onClosed = vi.fn();
    component.closed.subscribe(onClosed);

    const dialog = fixture.nativeElement.querySelector(
      'dialog.terraco-lightbox-dialog',
    ) as HTMLDialogElement;
    const headerBar = dialog.firstElementChild as HTMLElement;
    const footerBar = dialog.lastElementChild as HTMLElement;
    const img = dialog.querySelector('[data-testid="lightbox-image"]') as HTMLImageElement;
    const caption = footerBar.querySelector('p') as HTMLParagraphElement;
    const toolbar = dialog.querySelector('[data-testid="lightbox-toolbar"]') as HTMLElement;

    expect(headerBar).not.toBeNull();
    expect(footerBar).not.toBeNull();
    expect(img).not.toBeNull();
    expect(caption).not.toBeNull();
    expect(toolbar).not.toBeNull();

    // Non-dismissible targets: image, caption paragraph, toolbar padding
    img.click();
    caption.click();
    toolbar.click();
    await fixture.whenStable();
    expect(onClosed).not.toHaveBeenCalled();

    // Zoomed pan controls padding should also not dismiss
    component.zoomIn();
    await fixture.whenStable();
    const panControls = dialog.querySelector(
      '[data-testid="lightbox-pan-controls"]',
    ) as HTMLElement;
    expect(panControls).not.toBeNull();
    panControls.click();
    await fixture.whenStable();
    expect(onClosed).not.toHaveBeenCalled();

    // Error card should also not dismiss
    img.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    const errorCard = dialog.querySelector('[data-testid="lightbox-error"]') as HTMLElement;
    expect(errorCard).not.toBeNull();
    errorCard.click();
    await fixture.whenStable();
    expect(onClosed).not.toHaveBeenCalled();

    // Clicking empty space in header bar dismisses
    headerBar.click();
    await fixture.whenStable();
    expect(onClosed).toHaveBeenCalledTimes(1);

    // Reopen and verify clicking empty space in footer bar also dismisses
    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    footerBar.click();
    await fixture.whenStable();
    expect(onClosed).toHaveBeenCalledTimes(2);
  });

  it('ignores modified ArrowLeft and ArrowRight shortcuts (Alt, Ctrl, Meta, Shift) at 100% zoom and while zoomed', async () => {
    await fixture.whenStable();
    const modifiers: Partial<KeyboardEventInit>[] = [
      { altKey: true },
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
    ];

    for (const modifier of modifiers) {
      const rightEvent = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        cancelable: true,
        ...modifier,
      });
      document.dispatchEvent(rightEvent);
      expect(rightEvent.defaultPrevented).toBe(false);
      expect(component.currentIndex()).toBe(0);

      const leftEvent = new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        cancelable: true,
        ...modifier,
      });
      document.dispatchEvent(leftEvent);
      expect(leftEvent.defaultPrevented).toBe(false);
      expect(component.currentIndex()).toBe(0);
    }

    // While zoomed, modified arrow keys should also pass through without panning
    component.zoomIn();
    component.zoomIn();
    await fixture.whenStable();

    for (const modifier of modifiers) {
      const rightEvent = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        cancelable: true,
        ...modifier,
      });
      document.dispatchEvent(rightEvent);
      expect(rightEvent.defaultPrevented).toBe(false);
      expect(component.panX()).toBe(0);
      expect(component.panY()).toBe(0);
    }
  });

  it('keeps inner lightbox markup mounted when closing so CSS exit transitions stay visible', async () => {
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-image"]')).not.toBeNull();

    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-image"]')).not.toBeNull();
  });

  it('restores focus to the opening trigger on close and falls back to main landmark when trigger is disconnected', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.textContent = 'Abrir galeria';
    main.appendChild(trigger);
    document.body.appendChild(main);

    try {
      fixture.componentRef.setInput('isOpen', false);
      await fixture.whenStable();

      trigger.focus();
      expect(document.activeElement).toBe(trigger);

      fixture.componentRef.setInput('isOpen', true);
      await fixture.whenStable();

      component.close();
      fixture.componentRef.setInput('isOpen', false);
      await fixture.whenStable();

      expect(document.activeElement).toBe(trigger);

      // Reopen, disconnect the trigger while open, then close -> falls back to #main-content
      trigger.focus();
      fixture.componentRef.setInput('isOpen', true);
      await fixture.whenStable();

      trigger.remove();
      component.close();
      fixture.componentRef.setInput('isOpen', false);
      await fixture.whenStable();

      expect(document.activeElement).toBe(main);
    } finally {
      main.remove();
    }
  });
});
