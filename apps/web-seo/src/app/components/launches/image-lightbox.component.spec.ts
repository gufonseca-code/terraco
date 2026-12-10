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
    buttons[3]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scale()).toBe(1.5);
    expect(buttons[2]?.textContent?.trim()).toBe('1.5x');

    buttons[2]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.scale()).toBe(1);
    expect(buttons[2]?.textContent?.trim()).toBe('1x');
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
});
