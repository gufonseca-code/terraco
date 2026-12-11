import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LaunchEmbedMediaItem, LaunchMediaItem } from '../../core';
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

    // Zoom via keyboard '+' when stage has focus and verify closing dialog resets state
    stage.focus();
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

    // Keyboard '-' steps down and '0' resets when stage has focus
    stage.focus();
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

  it('renders single-pointer pan buttons only when zoomed, pans on click, disables at bounds, and keeps focus inside dialog on reset', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('images', [MOCK_IMAGES[0]]);
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const component = fixture.componentInstance;
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-media-stage"]',
    ) as HTMLElement;

    // Pan pad is hidden at 1x
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-pan-controls"]')).toBeNull();

    // Zoom to 1.5x (fallback 360px => maxX = 90, maxY = 90)
    component.zoomIn();
    await fixture.whenStable();

    const panPad = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-pan-controls"]',
    ) as HTMLElement | null;
    expect(panPad).not.toBeNull();

    const panUpBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-pan-up"]',
    ) as HTMLButtonElement;
    const panDownBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-pan-down"]',
    ) as HTMLButtonElement;
    const panLeftBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-pan-left"]',
    ) as HTMLButtonElement;
    const panRightBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-pan-right"]',
    ) as HTMLButtonElement;

    for (const btn of [panUpBtn, panDownBtn, panLeftBtn, panRightBtn]) {
      expect(btn.disabled).toBe(false);
      expect(btn.classList.contains('terraco-m3-icon-btn')).toBe(true);
      expect(btn.classList.contains('min-h-[44px]')).toBe(true);
      expect(btn.classList.contains('min-w-[44px]')).toBe(true);
      expect(btn.classList.contains('lg:min-h-[36px]')).toBe(true);
      expect(btn.classList.contains('lg:min-w-[36px]')).toBe(true);
    }

    // Pointer events on pan controls do not propagate to backdrop dismiss
    const closeSpy = vi.spyOn(component, 'close');
    panLeftBtn.dispatchEvent(createPointerEvent('pointerdown', { pointerId: 1 }));
    panLeftBtn.dispatchEvent(createPointerEvent('pointerup', { pointerId: 1 }));
    expect(closeSpy).not.toHaveBeenCalled();

    // Clicking pan buttons updates translateX/translateY and clamps + disables at bounds
    panLeftBtn.click();
    await fixture.whenStable();
    expect(component.translateX()).toBe(48);
    expect(panLeftBtn.disabled).toBe(false);

    panLeftBtn.click();
    await fixture.whenStable();
    expect(component.translateX()).toBe(90);
    expect(panLeftBtn.disabled).toBe(true);
    expect(panRightBtn.disabled).toBe(false);

    panRightBtn.click();
    panRightBtn.click();
    panRightBtn.click();
    panRightBtn.click();
    await fixture.whenStable();
    expect(component.translateX()).toBe(-90);
    expect(panRightBtn.disabled).toBe(true);
    expect(panLeftBtn.disabled).toBe(false);

    panUpBtn.click();
    panUpBtn.click();
    await fixture.whenStable();
    expect(component.translateY()).toBe(90);
    expect(panUpBtn.disabled).toBe(true);
    expect(panDownBtn.disabled).toBe(false);

    panDownBtn.click();
    panDownBtn.click();
    panDownBtn.click();
    panDownBtn.click();
    await fixture.whenStable();
    expect(component.translateY()).toBe(-90);
    expect(panDownBtn.disabled).toBe(true);
    expect(panUpBtn.disabled).toBe(false);

    // If a pan button holds focus when zoom resets to 1x, focus moves to #mediaStageRef inside the dialog
    panUpBtn.focus();
    expect(document.activeElement).toBe(panUpBtn);

    component.resetZoom();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-pan-controls"]')).toBeNull();
    expect(document.activeElement).toBe(stage);
  });

  it('scopes +, =, -, _, and 0 zoom shortcuts to focused #mediaStageRef without modifier keys', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const component = fixture.componentInstance;
    const closeBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Fechar galeria"]',
    ) as HTMLButtonElement;
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-media-stage"]',
    ) as HTMLElement;

    expect(stage.getAttribute('tabindex')).toBe('0');
    expect(stage.getAttribute('role')).toBe('group');
    expect(stage.getAttribute('aria-label')).toBeTruthy();

    // Ignored while Close button holds focus
    closeBtn.focus();
    expect(document.activeElement).toBe(closeBtn);

    const plusWhileClose = new KeyboardEvent('keydown', { key: '+', cancelable: true });
    component.onKeydown(plusWhileClose);
    expect(plusWhileClose.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1);

    component.zoomIn();
    await fixture.whenStable();
    expect(component.scale()).toBe(1.5);

    const minusWhileClose = new KeyboardEvent('keydown', { key: '-', cancelable: true });
    component.onKeydown(minusWhileClose);
    expect(minusWhileClose.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1.5);

    const zeroWhileClose = new KeyboardEvent('keydown', { key: '0', cancelable: true });
    component.onKeydown(zeroWhileClose);
    expect(zeroWhileClose.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1.5);

    // Ignored when Ctrl/Meta/Alt modifier is pressed even if stage has focus
    stage.focus();
    expect(document.activeElement).toBe(stage);

    const ctrlPlus = new KeyboardEvent('keydown', { key: '+', ctrlKey: true, cancelable: true });
    component.onKeydown(ctrlPlus);
    expect(ctrlPlus.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1.5);

    const metaZero = new KeyboardEvent('keydown', { key: '0', metaKey: true, cancelable: true });
    component.onKeydown(metaZero);
    expect(metaZero.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1.5);

    // Works when #mediaStageRef has focus and no modifier is held
    const plusOnStage = new KeyboardEvent('keydown', { key: '+', cancelable: true });
    component.onKeydown(plusOnStage);
    await fixture.whenStable();
    expect(plusOnStage.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(2);

    const minusOnStage = new KeyboardEvent('keydown', { key: '-', cancelable: true });
    component.onKeydown(minusOnStage);
    await fixture.whenStable();
    expect(minusOnStage.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1.5);

    const zeroOnStage = new KeyboardEvent('keydown', { key: '0', cancelable: true });
    component.onKeydown(zeroOnStage);
    await fixture.whenStable();
    expect(zeroOnStage.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1);
  });

  it('starts desktop and mobile zoom reset accessible names with their visible text', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const desktopReset = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-desktop-zoom-reset"]',
    ) as HTMLButtonElement;
    const mobileReset = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-zoom-reset"]',
    ) as HTMLButtonElement;

    expect(desktopReset.textContent?.trim()).toBe('Resetar');
    expect(desktopReset.getAttribute('aria-label')).toBe('Resetar zoom');
    expect(desktopReset.getAttribute('aria-label')?.startsWith('Resetar')).toBe(true);

    expect(mobileReset.textContent?.trim()).toBe('100%');
    expect(mobileReset.getAttribute('aria-label')).toBe('100%, resetar zoom');

    fixture.componentInstance.zoomIn();
    await fixture.whenStable();

    expect(mobileReset.textContent?.trim()).toBe('150%');
    expect(mobileReset.getAttribute('aria-label')).toBe('150%, resetar zoom');
  });

  it('filters photos by category inside the lightbox, opens scoped to initialCategory, and navigates with ArrowLeft/ArrowRight', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    const categorizedImages: readonly LaunchMediaItem[] = [
      {
        url: '/images/lancamentos/prime-view/fachada.webp',
        alt: 'Fachada principal',
        category: 'fachada',
      },
      {
        url: '/images/lancamentos/prime-view/sala.webp',
        alt: 'Sala integrada',
        category: 'apartamento',
      },
      {
        url: '/images/lancamentos/prime-view/suite.webp',
        alt: 'Suíte master',
        category: 'apartamento',
      },
      {
        url: '/images/lancamentos/prime-view/piscina.webp',
        alt: 'Piscina adulto',
        category: 'lazer',
      },
    ];

    fixture.componentRef.setInput('images', categorizedImages);
    fixture.componentRef.setInput('enableCategories', true);
    fixture.componentRef.setInput('initialCategory', 'apartamento');
    fixture.componentRef.setInput('initialIndex', 0);
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const chips = Array.from(
      host.querySelectorAll('[data-testid="lightbox-category-chips"] button'),
    ) as HTMLButtonElement[];
    expect(chips.map((btn) => btn.getAttribute('data-category'))).toEqual([
      'all',
      'apartamento',
      'lazer',
      'fachada',
    ]);

    const counter = host.querySelector('[data-testid="lightbox-counter"]') as HTMLElement;
    expect(counter.textContent?.trim()).toBe('1 / 2');
    expect(fixture.componentInstance.currentImage()?.alt).toBe('Sala integrada');

    // ArrowRight cycles within the active category
    fixture.componentInstance.onKeydown(
      new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }),
    );
    await fixture.whenStable();
    expect(counter.textContent?.trim()).toBe('2 / 2');
    expect(fixture.componentInstance.currentImage()?.alt).toBe('Suíte master');

    // Clicking Lazer switches to the 1 lazer photo and resets index to 0
    const lazerChip = chips.find((btn) => btn.getAttribute('data-category') === 'lazer')!;
    lazerChip.click();
    await fixture.whenStable();
    expect(counter.textContent?.trim()).toBe('1 / 1');
    expect(fixture.componentInstance.currentImage()?.alt).toBe('Piscina adulto');
  });

  it('supports click-to-load video and 360° tour embeds with allowlist validation and restrictive iframe attributes', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    const videos: readonly LaunchEmbedMediaItem[] = [
      {
        title: 'Tour guiado Prime View',
        url: 'https://www.youtube-nocookie.com/embed/abc123',
        posterUrl: '/images/lancamentos/prime-view/gallery-1.webp',
        duration: '2:15',
      },
      {
        title: 'Origem não permitida',
        url: 'https://malicious.example.com/embed/bad',
      },
    ];
    const tour360: LaunchEmbedMediaItem = {
      title: 'Tour 360° do decorado',
      url: 'https://my.matterport.com/show/?m=xyz789',
      posterUrl: '/images/lancamentos/prime-view/gallery-2.webp',
    };

    fixture.componentRef.setInput('videos', videos);
    fixture.componentRef.setInput('tour360', tour360);
    fixture.componentRef.setInput('initialMode', 'video');
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    // Disallowed video URL is rejected; zero iframes before explicit click
    expect(fixture.componentInstance.validVideos()).toHaveLength(1);
    expect(host.querySelector('[data-testid="lightbox-embed-stage"]')).not.toBeNull();
    expect(host.querySelector('iframe')).toBeNull();

    const activateBtn = host.querySelector(
      '[data-testid="lightbox-embed-activate-btn"]',
    ) as HTMLButtonElement;
    activateBtn.click();
    await fixture.whenStable();

    const iframe = host.querySelector(
      '[data-testid="lightbox-embed-iframe"]',
    ) as HTMLIFrameElement | null;
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('sandbox')).toBe(
      'allow-scripts allow-same-origin allow-presentation allow-popups',
    );
    expect(iframe?.getAttribute('loading')).toBe('lazy');
    expect(iframe?.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(iframe?.getAttribute('allow')).toBe('fullscreen');

    // Switch to Tour 360° -> unmounts video iframe until user clicks to activate tour
    const tourTab = host.querySelector(
      '[data-testid="lightbox-mode-tour360"]',
    ) as HTMLButtonElement;
    tourTab.click();
    await fixture.whenStable();
    expect(host.querySelector('iframe')).toBeNull();

    const activateTourBtn = host.querySelector(
      '[data-testid="lightbox-embed-activate-btn"]',
    ) as HTMLButtonElement;
    activateTourBtn.click();
    await fixture.whenStable();
    expect(host.querySelector('[data-testid="lightbox-embed-iframe"]')).not.toBeNull();

    // Closing dialog unmounts iframe cleanly
    fixture.componentRef.setInput('isOpen', false);
    await fixture.whenStable();
    expect(host.querySelector('iframe')).toBeNull();
  });
});
