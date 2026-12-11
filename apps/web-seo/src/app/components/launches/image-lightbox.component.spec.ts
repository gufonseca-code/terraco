import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LaunchMediaItem } from '../../core';
import { ImageLightboxComponent } from './image-lightbox.component';

const MOCK_IMAGES: readonly LaunchMediaItem[] = [
  {
    url: '/images/lancamentos/prime-view/gallery-1.webp',
    alt: 'Fachada do Prime View',
    width: 1200,
    height: 800,
  },
  {
    url: '/images/lancamentos/prime-view/gallery-2.webp',
    alt: 'Terraço e área de lazer',
    width: 1200,
    height: 800,
  },
];

function stubDialogMethods(dialog: HTMLDialogElement): void {
  dialog.showModal = vi.fn(() => {
    dialog.setAttribute('open', '');
  });
  dialog.close = vi.fn(() => {
    dialog.removeAttribute('open');
  });
}

function createPointerEvent(
  type: string,
  options: {
    pointerId?: number;
    clientX?: number;
    clientY?: number;
    pointerType?: string;
    button?: number;
  } = {},
): PointerEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
  Object.defineProperties(event, {
    pointerId: { value: options.pointerId ?? 1 },
    clientX: { value: options.clientX ?? 0 },
    clientY: { value: options.clientY ?? 0 },
    pointerType: { value: options.pointerType ?? 'touch' },
    button: { value: options.button ?? 0 },
  });
  return event;
}

describe('ImageLightboxComponent', () => {
  let fixture: ComponentFixture<ImageLightboxComponent>;
  let openerButton: HTMLButtonElement;
  let fallbackButton: HTMLButtonElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ImageLightboxComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(ImageLightboxComponent);
    fixture.componentRef.setInput('images', MOCK_IMAGES);
    fixture.componentRef.setInput('isOpen', false);

    openerButton = document.createElement('button');
    openerButton.type = 'button';
    openerButton.textContent = 'Abrir foto';
    document.body.appendChild(openerButton);

    fallbackButton = document.createElement('button');
    fallbackButton.type = 'button';
    fallbackButton.textContent = 'Fallback';
    document.body.appendChild(fallbackButton);
  });

  afterEach(() => {
    openerButton.remove();
    fallbackButton.remove();
    vi.restoreAllMocks();
  });

  it('restores focus to the supplied openerElement when closed', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    openerButton.focus();
    fixture.componentRef.setInput('openerElement', openerButton);
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    expect(dialog.showModal).toHaveBeenCalledTimes(1);

    const closeBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Fechar galeria"]',
    ) as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();
    closeBtn?.focus();

    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();

    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(openerButton);
  });

  it('auto-captures activeElement when openerElement is not provided and restores it on close', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    openerButton.focus();
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const closeBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Fechar galeria"]',
    ) as HTMLButtonElement | null;
    closeBtn?.focus();

    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();

    expect(document.activeElement).toBe(openerButton);
  });

  it('falls back to fallbackFocusTarget when openerElement is disconnected', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('openerElement', openerButton);
    fixture.componentRef.setInput('fallbackFocusTarget', fallbackButton);
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    openerButton.remove();
    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();

    expect(document.activeElement).toBe(fallbackButton);
  });

  it('removes mobile horizontal margins on dialog/figure and renders 44px bottom pill controls for navigation and zoom', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    expect(dialog.classList.contains('open:p-4')).toBe(false);
    expect(dialog.classList.contains('open:px-0')).toBe(true);

    const figure = fixture.nativeElement.querySelector('figure') as HTMLElement | null;
    expect(figure).not.toBeNull();
    expect(figure?.classList.contains('px-12')).toBe(false);
    expect(figure?.classList.contains('sm:px-16')).toBe(true);
    expect(figure?.classList.contains('touch-none')).toBe(true);

    const controls = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-mobile-controls"]',
    ) as HTMLElement | null;
    expect(controls).not.toBeNull();

    const buttons = Array.from(controls?.querySelectorAll('button') ?? []) as HTMLButtonElement[];
    expect(buttons).toHaveLength(5);
    for (const button of buttons) {
      expect(button.classList.contains('min-h-[44px]')).toBe(true);
      expect(button.classList.contains('min-w-[44px]')).toBe(true);
    }

    // Mobile prev/next are hidden on sm+ where side arrows are shown
    expect(buttons[0]?.classList.contains('sm:hidden')).toBe(true);
    expect(buttons[4]?.classList.contains('sm:hidden')).toBe(true);

    // Next and previous navigation
    buttons[4]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.currentIndex()).toBe(1);

    buttons[0]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.currentIndex()).toBe(0);

    // Zoom in, reset, and zoom out controls
    expect(buttons[2]?.disabled).toBe(true);
    expect(buttons[2]?.textContent?.trim()).toBe('100%');
    expect(buttons[2]?.getAttribute('aria-live')).toBe('polite');
    expect(buttons[2]?.getAttribute('aria-atomic')).toBe('true');

    buttons[3]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scale()).toBe(1.5);
    expect(buttons[2]?.disabled).toBe(false);
    expect(buttons[2]?.textContent?.trim()).toBe('150%');

    buttons[2]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scale()).toBe(1);
    expect(buttons[2]?.disabled).toBe(true);
    expect(buttons[2]?.textContent?.trim()).toBe('100%');
  });

  it('supports double-tap zoom toggle (1x <-> 2.25x), bounded drag-to-pan, and resets transform on slide change or close', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-media-stage"]',
    ) as HTMLElement;
    const component = fixture.componentInstance;

    // First tap + second tap within 300ms toggles zoom to 2.25x
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 1, clientX: 180, clientY: 220 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 1, clientX: 180, clientY: 220 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 2, clientX: 185, clientY: 222 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 2, clientX: 185, clientY: 222 }),
    );
    await fixture.whenStable();

    expect(component.scale()).toBe(2.25);

    // Drag to pan while zoomed
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 3, clientX: 200, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointermove', { pointerId: 3, clientX: 260, clientY: 160 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 3, clientX: 260, clientY: 160 }),
    );
    await fixture.whenStable();

    expect(component.translateX()).toBe(60);
    expect(component.translateY()).toBe(-40);

    // Changing slide resets scale and pan to 1x and (0, 0)
    component.next();
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(1);
    expect(component.scale()).toBe(1);
    expect(component.translateX()).toBe(0);
    expect(component.translateY()).toBe(0);

    // Zoom via keyboard '+' and verify closing dialog resets state
    component.onKeydown(new KeyboardEvent('keydown', { key: '+' }));
    await fixture.whenStable();
    expect(component.scale()).toBe(1.5);

    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();
    expect(component.scale()).toBe(1);
    expect(component.translateX()).toBe(0);
    expect(component.translateY()).toBe(0);
  });

  it('navigates slides via horizontal swipe at 1x and zooms via two-pointer pinch up to 3x', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-media-stage"]',
    ) as HTMLElement;
    const component = fixture.componentInstance;

    // Swipe left advances to next image
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 1, clientX: 260, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointermove', { pointerId: 1, clientX: 140, clientY: 204 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 1, clientX: 140, clientY: 204 }),
    );
    await fixture.whenStable();

    expect(component.currentIndex()).toBe(1);
    expect(component.translateX()).toBe(0);

    // Swipe right returns to previous image
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 2, clientX: 100, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointermove', { pointerId: 2, clientX: 220, clientY: 198 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 2, clientX: 220, clientY: 198 }),
    );
    await fixture.whenStable();

    expect(component.currentIndex()).toBe(0);

    // Two-finger pinch zooms and clamps at 3x max
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 10, clientX: 150, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 11, clientX: 200, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointermove', { pointerId: 11, clientX: 350, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 10, clientX: 150, clientY: 200 }),
    );
    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 11, clientX: 350, clientY: 200 }),
    );
    await fixture.whenStable();

    expect(component.scale()).toBe(3);
  });

  it('enforces zoom button bounds on the desktop toolbar, supports keyboard shortcuts (+/-/0), and handles wheel zoom', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const component = fixture.componentInstance;
    const zoomOutBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-desktop-zoom-out"]',
    ) as HTMLButtonElement;
    const zoomInBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-desktop-zoom-in"]',
    ) as HTMLButtonElement;
    const resetBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-desktop-zoom-reset"]',
    ) as HTMLButtonElement;
    const readout = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-zoom-readout"]',
    ) as HTMLElement;
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-media-stage"]',
    ) as HTMLElement;

    expect(zoomOutBtn.disabled).toBe(true);
    expect(resetBtn.disabled).toBe(true);
    expect(zoomInBtn.disabled).toBe(false);
    expect(readout.textContent?.trim()).toBe('100%');
    expect(readout.getAttribute('aria-live')).toBe('polite');
    expect(readout.getAttribute('aria-atomic')).toBe('true');

    // Click zoom in up to max bound (300%)
    for (let step = 0; step < 5; step += 1) {
      zoomInBtn.click();
      await fixture.whenStable();
    }
    expect(component.scale()).toBe(3);
    expect(readout.textContent?.trim()).toBe('300%');
    expect(zoomInBtn.disabled).toBe(true);
    expect(zoomOutBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(false);

    // Keyboard '-' steps down and '0' resets
    component.onKeydown(new KeyboardEvent('keydown', { key: '-' }));
    await fixture.whenStable();
    expect(component.scale()).toBe(2.5);
    expect(readout.textContent?.trim()).toBe('250%');

    component.onKeydown(new KeyboardEvent('keydown', { key: '0' }));
    await fixture.whenStable();
    expect(component.scale()).toBe(1);
    expect(readout.textContent?.trim()).toBe('100%');
    expect(zoomOutBtn.disabled).toBe(true);
    expect(resetBtn.disabled).toBe(true);

    // Wheel up zooms in incrementally (not a 50% jump), wheel down zooms back out
    const wheelUp = new WheelEvent('wheel', { deltaY: -120, deltaMode: 0, cancelable: true });
    stage.dispatchEvent(wheelUp);
    await fixture.whenStable();
    expect(wheelUp.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1.24);
    expect(readout.textContent?.trim()).toBe('124%');

    // Small trackpad pixel delta scales proportionally
    const trackpadPinch = new WheelEvent('wheel', { deltaY: -10, deltaMode: 0, cancelable: true });
    stage.dispatchEvent(trackpadPinch);
    await fixture.whenStable();
    expect(component.scale()).toBe(1.26);
    expect(readout.textContent?.trim()).toBe('126%');

    // DOM_DELTA_LINE mouse wheel normalizes line units
    const lineWheel = new WheelEvent('wheel', { deltaY: -3, deltaMode: 1, cancelable: true });
    stage.dispatchEvent(lineWheel);
    await fixture.whenStable();
    expect(component.scale()).toBe(1.404);

    // Large wheel spikes are clamped per event
    const hugeWheel = new WheelEvent('wheel', { deltaY: -5000, deltaMode: 0, cancelable: true });
    stage.dispatchEvent(hugeWheel);
    await fixture.whenStable();
    expect(component.scale()).toBe(1.654);

    // Wheel down zooms back out cleanly
    for (let i = 0; i < 4; i += 1) {
      const wheelDown = new WheelEvent('wheel', { deltaY: 120, deltaMode: 0, cancelable: true });
      stage.dispatchEvent(wheelDown);
      await fixture.whenStable();
      expect(wheelDown.defaultPrevented).toBe(true);
    }
    expect(component.scale()).toBe(1);
    expect(readout.textContent?.trim()).toBe('100%');
  });

  it('applies M3 inverse pill classes, disabled cursor guards, and spring media transitions', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('downloadLabel', 'Baixar planta');
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const resetBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-desktop-zoom-reset"]',
    ) as HTMLButtonElement;
    const downloadLink = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-download-action"]',
    ) as HTMLAnchorElement;
    const zoomOutBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-desktop-zoom-out"]',
    ) as HTMLButtonElement;
    const activeImage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-active-image"]',
    ) as HTMLImageElement;
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-media-stage"]',
    ) as HTMLElement;

    expect(resetBtn.classList.contains('terraco-btn')).toBe(true);
    expect(resetBtn.classList.contains('terraco-m3-icon-btn')).toBe(false);
    expect(resetBtn.classList.contains('rounded-full')).toBe(false);
    expect(resetBtn.classList.contains('disabled:cursor-not-allowed')).toBe(true);

    expect(downloadLink.classList.contains('terraco-btn')).toBe(true);
    expect(downloadLink.classList.contains('terraco-m3-icon-btn')).toBe(false);
    expect(downloadLink.classList.contains('rounded-full')).toBe(false);

    expect(zoomOutBtn.classList.contains('disabled:cursor-not-allowed')).toBe(true);

    // Idle image uses M3 spring class instead of duration-200
    expect(activeImage.classList.contains('terraco-lightbox-media')).toBe(true);
    expect(activeImage.classList.contains('motion-reduce:transition-none')).toBe(true);
    expect(activeImage.classList.contains('duration-200')).toBe(false);

    // Active pointer gesture disables transitions for lag-free tracking
    stage.dispatchEvent(
      createPointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 }),
    );
    await fixture.whenStable();
    expect(activeImage.classList.contains('transition-none')).toBe(true);
    expect(activeImage.classList.contains('terraco-lightbox-media')).toBe(false);

    stage.dispatchEvent(
      createPointerEvent('pointerup', { pointerId: 1, clientX: 100, clientY: 100 }),
    );
    await fixture.whenStable();
    expect(activeImage.classList.contains('terraco-lightbox-media')).toBe(true);
  });

  it('pans with arrow keys while zoomed and switches slides on ArrowLeft/ArrowRight at 1x', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const component = fixture.componentInstance;

    // At 1x, ArrowRight/ArrowLeft switch slides
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(1);

    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(0);

    // Zoom in to 2x and verify all four arrow keys pan without switching slides
    component.zoomIn();
    component.zoomIn();
    await fixture.whenStable();
    expect(component.scale()).toBe(2);

    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(0);
    expect(component.translateX()).toBe(-48);

    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
    await fixture.whenStable();
    expect(component.currentIndex()).toBe(0);
    expect(component.translateX()).toBe(0);

    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    await fixture.whenStable();
    expect(component.translateY()).toBe(-48);

    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }));
    await fixture.whenStable();
    expect(component.translateY()).toBe(0);

    // Repeated panning clamps to image bounds (fallback 360px at 2x => max 180px)
    for (let step = 0; step < 10; step += 1) {
      component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
    }
    await fixture.whenStable();
    expect(component.translateX()).toBe(180);
  });

  it('renders a download link for the active image with slugified filename and safe external attributes', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('downloadLabel', 'Baixar planta');
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const downloadLink = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-download-action"]',
    ) as HTMLAnchorElement | null;
    expect(downloadLink).not.toBeNull();
    expect(downloadLink?.getAttribute('href')).toBe(
      '/images/lancamentos/prime-view/gallery-1.webp',
    );
    expect(downloadLink?.getAttribute('download')).toBe('fachada-do-prime-view.webp');
    expect(downloadLink?.getAttribute('target')).toBe('_blank');
    expect(downloadLink?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(downloadLink?.textContent).toContain('Baixar planta');

    fixture.componentInstance.next();
    await fixture.whenStable();

    expect(downloadLink?.getAttribute('href')).toBe(
      '/images/lancamentos/prime-view/gallery-2.webp',
    );
    expect(downloadLink?.getAttribute('download')).toBe('terraco-e-area-de-lazer.webp');
  });

  it('mounts a persistent modal status region inside dialog, announces slide changes atomically, and links img to figcaption inside figure', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    // Persistent sr-only status region exists inside <dialog> even before opening
    const statusRegion = dialog.querySelector(
      '[data-testid="lightbox-status"]',
    ) as HTMLElement | null;
    expect(statusRegion).not.toBeNull();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.classList.contains('sr-only')).toBe(true);
    expect(statusRegion?.textContent?.trim()).toBe('');

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    // Visual counter is hidden from screen readers to prevent duplicate speech
    const visualCounter = dialog.querySelector('p.type-numeric') as HTMLElement | null;
    expect(visualCounter?.textContent?.trim()).toBe('1 / 2');
    expect(visualCounter?.getAttribute('aria-hidden')).toBe('true');
    expect(visualCounter?.getAttribute('aria-live')).toBeNull();

    // Caption is exposed as <figcaption> inside <figure> and linked to <img> without duplicating alt
    const figure = dialog.querySelector('figure') as HTMLElement | null;
    const caption = figure?.querySelector(
      'figcaption[data-testid="lightbox-caption"]',
    ) as HTMLElement | null;
    const img = figure?.querySelector(
      'img[data-testid="lightbox-active-image"]',
    ) as HTMLImageElement | null;
    expect(caption).not.toBeNull();
    expect(caption?.textContent?.trim()).toBe('Fachada do Prime View');
    expect(caption?.id).toBe(fixture.componentInstance.captionId);
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('aria-labelledby')).toBe(caption?.id);

    // Navigating slides announces both position and media.alt atomically
    fixture.componentInstance.next();
    await fixture.whenStable();
    expect(statusRegion?.textContent?.trim()).toBe('Imagem 2 de 2: Terraço e área de lazer');
    expect(caption?.textContent?.trim()).toBe('Terraço e área de lazer');

    fixture.componentInstance.previous();
    await fixture.whenStable();
    expect(statusRegion?.textContent?.trim()).toBe('Imagem 1 de 2: Fachada do Prime View');

    // Closing clears the modal status announcement
    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();
    expect(statusRegion?.textContent?.trim()).toBe('');
  });
});
