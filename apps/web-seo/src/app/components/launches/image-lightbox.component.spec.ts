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

  it('removes mobile px-12 squeezing on figure and renders 44px mobile bottom navigation controls', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const figure = fixture.nativeElement.querySelector('figure') as HTMLElement | null;
    expect(figure).not.toBeNull();
    expect(figure?.classList.contains('px-12')).toBe(false);
    expect(figure?.classList.contains('sm:px-16')).toBe(true);

    const mobileControls = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-mobile-controls"]',
    ) as HTMLElement | null;
    expect(mobileControls).not.toBeNull();
    expect(mobileControls?.classList.contains('sm:hidden')).toBe(true);

    const mobileButtons = Array.from(
      mobileControls?.querySelectorAll('button') ?? [],
    ) as HTMLButtonElement[];
    expect(mobileButtons).toHaveLength(2);
    for (const button of mobileButtons) {
      expect(button.classList.contains('min-h-[44px]')).toBe(true);
      expect(button.classList.contains('min-w-[44px]')).toBe(true);
    }

    mobileButtons[1]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.currentIndex()).toBe(1);

    mobileButtons[0]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.currentIndex()).toBe(0);
  });
});
