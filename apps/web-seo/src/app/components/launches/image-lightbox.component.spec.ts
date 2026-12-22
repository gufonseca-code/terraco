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
});
