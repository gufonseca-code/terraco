import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
    const mobileStatus = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-mobile-zoom-status"]',
    ) as HTMLElement | null;
    expect(mobileStatus).not.toBeNull();
    expect(mobileStatus?.getAttribute('role')).toBe('status');
    expect(mobileStatus?.getAttribute('aria-live')).toBe('polite');
    expect(mobileStatus?.getAttribute('aria-atomic')).toBe('true');
    expect(mobileStatus?.classList.contains('sr-only')).toBe(true);
    expect(mobileStatus?.textContent?.trim()).toBe('Zoom 100%');

    expect(buttons[2]?.disabled).toBe(true);
    expect(buttons[2]?.classList.contains('disabled:opacity-40')).toBe(true);
    expect(buttons[2]?.textContent?.trim()).toBe('100%');
    expect(buttons[2]?.getAttribute('aria-live')).toBeNull();
    expect(buttons[2]?.getAttribute('aria-atomic')).toBeNull();

    buttons[3]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scale()).toBe(1.5);
    expect(buttons[2]?.disabled).toBe(false);
    expect(buttons[2]?.textContent?.trim()).toBe('150%');
    expect(mobileStatus?.textContent?.trim()).toBe('Zoom 150%');

    buttons[2]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scale()).toBe(1);
    expect(buttons[2]?.disabled).toBe(true);
    expect(buttons[2]?.textContent?.trim()).toBe('100%');
    expect(mobileStatus?.textContent?.trim()).toBe('Zoom 100%');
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
    const templateSource = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'image-lightbox.component.html'),
      'utf8',
    );
    expect(templateSource).toContain('animate.enter="terraco-toolbar-enter"');
    expect(templateSource).toContain('animate.leave="terraco-toolbar-leave"');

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
    const panResetBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-pan-reset"]',
    ) as HTMLButtonElement;

    expect(panResetBtn).not.toBeNull();
    expect(panResetBtn.classList.contains('col-start-2')).toBe(true);
    expect(panResetBtn.classList.contains('row-start-2')).toBe(true);
    expect(panResetBtn.querySelector('use')?.getAttribute('href')).toContain('#refresh');

    for (const btn of [panUpBtn, panDownBtn, panLeftBtn, panRightBtn, panResetBtn]) {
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

    // Clicking the center pan reset button resets zoom and moves focus to #mediaStageRef before unmount
    panResetBtn.focus();
    expect(document.activeElement).toBe(panResetBtn);

    panResetBtn.click();
    await fixture.whenStable();
    expect(component.scale()).toBe(1);
    expect(component.translateX()).toBe(0);
    expect(component.translateY()).toBe(0);
    expect(fixture.nativeElement.querySelector('[data-testid="lightbox-pan-controls"]')).toBeNull();
    expect(document.activeElement).toBe(stage);
  });

  it('consolidates desktop navigation, zoom, and download into one bottom toolbar and hides nav controls for single-image galleries', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const desktopToolbar = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-desktop-controls"]',
    ) as HTMLElement | null;
    expect(desktopToolbar).not.toBeNull();

    const prevBtn = desktopToolbar?.querySelector(
      '[data-testid="lightbox-desktop-prev"]',
    ) as HTMLButtonElement | null;
    const nextBtn = desktopToolbar?.querySelector(
      '[data-testid="lightbox-desktop-next"]',
    ) as HTMLButtonElement | null;
    const navDivider = desktopToolbar?.querySelector(
      '[data-testid="lightbox-desktop-nav-divider"]',
    ) as HTMLElement | null;
    const zoomOutBtn = desktopToolbar?.querySelector('[data-testid="lightbox-desktop-zoom-out"]');
    const zoomReadout = desktopToolbar?.querySelector('[data-testid="lightbox-zoom-readout"]');
    const zoomInBtn = desktopToolbar?.querySelector('[data-testid="lightbox-desktop-zoom-in"]');
    const zoomResetBtn = desktopToolbar?.querySelector(
      '[data-testid="lightbox-desktop-zoom-reset"]',
    );
    const downloadLink = desktopToolbar?.querySelector('[data-testid="lightbox-download-action"]');
    const mobileHeaderDownload = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-mobile-download-action"]',
    ) as HTMLAnchorElement | null;

    expect(prevBtn).not.toBeNull();
    expect(nextBtn).not.toBeNull();
    expect(navDivider).not.toBeNull();
    expect(zoomOutBtn).not.toBeNull();
    expect(zoomReadout).not.toBeNull();
    expect(zoomInBtn).not.toBeNull();
    expect(zoomResetBtn).not.toBeNull();
    expect(downloadLink).not.toBeNull();
    expect(mobileHeaderDownload?.classList.contains('sm:hidden')).toBe(true);

    // Desktop prev/next buttons inside unified toolbar navigate slides
    nextBtn?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.currentIndex()).toBe(1);

    prevBtn?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.currentIndex()).toBe(0);

    // Single-image galleries hide desktop prev/next buttons and their divider
    fixture.componentRef.setInput('images', [MOCK_IMAGES[0]]);
    await fixture.whenStable();

    expect(desktopToolbar?.querySelector('[data-testid="lightbox-desktop-prev"]')).toBeNull();
    expect(desktopToolbar?.querySelector('[data-testid="lightbox-desktop-next"]')).toBeNull();
    expect(
      desktopToolbar?.querySelector('[data-testid="lightbox-desktop-nav-divider"]'),
    ).toBeNull();
    expect(
      desktopToolbar?.querySelector('[data-testid="lightbox-download-action"]'),
    ).not.toBeNull();
  });

  it('places autofocus on #mediaStageRef and enables +, =, -, _, and 0 zoom shortcuts anywhere inside dialog outside editable inputs', async () => {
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
    expect(stage.hasAttribute('autofocus')).toBe(true);
    expect(closeBtn.hasAttribute('autofocus')).toBe(false);
    expect(stage.getAttribute('role')).toBe('group');
    expect(stage.getAttribute('aria-label')).toBeTruthy();

    // Works immediately while focus sits on any non-editable control inside the dialog (e.g. Close button)
    closeBtn.focus();
    expect(document.activeElement).toBe(closeBtn);

    const plusWhileClose = new KeyboardEvent('keydown', { key: '+', cancelable: true });
    component.onKeydown(plusWhileClose);
    await fixture.whenStable();
    expect(plusWhileClose.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1.5);

    const minusWhileClose = new KeyboardEvent('keydown', { key: '-', cancelable: true });
    component.onKeydown(minusWhileClose);
    await fixture.whenStable();
    expect(minusWhileClose.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1);

    component.zoomIn();
    await fixture.whenStable();
    expect(component.scale()).toBe(1.5);

    const zeroWhileClose = new KeyboardEvent('keydown', { key: '0', cancelable: true });
    component.onKeydown(zeroWhileClose);
    await fixture.whenStable();
    expect(zeroWhileClose.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1);

    // Ignored when focus is outside the dialog
    openerButton.focus();
    expect(document.activeElement).toBe(openerButton);
    const plusOutside = new KeyboardEvent('keydown', { key: '+', cancelable: true });
    component.onKeydown(plusOutside);
    expect(plusOutside.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1);

    // Ignored when focus is inside an editable input inside the dialog
    const inputEl = document.createElement('input');
    dialog.appendChild(inputEl);
    inputEl.focus();
    expect(document.activeElement).toBe(inputEl);
    const plusInInput = new KeyboardEvent('keydown', { key: '+', cancelable: true });
    component.onKeydown(plusInInput);
    expect(plusInInput.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1);
    inputEl.remove();

    // Ignored when Ctrl/Meta/Alt modifier is pressed even if stage has focus
    stage.focus();
    expect(document.activeElement).toBe(stage);

    const ctrlPlus = new KeyboardEvent('keydown', { key: '+', ctrlKey: true, cancelable: true });
    component.onKeydown(ctrlPlus);
    expect(ctrlPlus.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1);

    const metaZero = new KeyboardEvent('keydown', { key: '0', metaKey: true, cancelable: true });
    component.onKeydown(metaZero);
    expect(metaZero.defaultPrevented).toBe(false);
    expect(component.scale()).toBe(1);

    // Works when #mediaStageRef has focus and no modifier is held
    const equalsOnStage = new KeyboardEvent('keydown', { key: '=', cancelable: true });
    component.onKeydown(equalsOnStage);
    await fixture.whenStable();
    expect(equalsOnStage.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1.5);

    const underscoreOnStage = new KeyboardEvent('keydown', { key: '_', cancelable: true });
    component.onKeydown(underscoreOnStage);
    await fixture.whenStable();
    expect(underscoreOnStage.defaultPrevented).toBe(true);
    expect(component.scale()).toBe(1);

    component.zoomIn();
    await fixture.whenStable();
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
});
