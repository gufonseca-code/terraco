import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { NavbarLinksComponent } from './navbar-links.component';

describe('NavbarLinksComponent native modal drawer lifecycle', () => {
  let fixture: ComponentFixture<NavbarLinksComponent>;
  let component: NavbarLinksComponent;
  let hostEl: HTMLElement;
  let dialogEl: HTMLDialogElement;
  let showModalSpy: ReturnType<typeof vi.fn>;
  let closeSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [NavbarLinksComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(NavbarLinksComponent);
    component = fixture.componentInstance;
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();

    dialogEl = hostEl.querySelector<HTMLDialogElement>('dialog#navbar-mobile-sheet')!;
    showModalSpy = vi.fn(() => {
      dialogEl.setAttribute('open', '');
    });
    closeSpy = vi.fn(() => {
      dialogEl.removeAttribute('open');
      dialogEl.dispatchEvent(new Event('close'));
    });
    dialogEl.showModal = showModalSpy as unknown as () => void;
    dialogEl.close = closeSpy as unknown as () => void;
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('sets aria-controls only while open, calls showModal(), and focuses the internal close button', async () => {
    const toggle = hostEl.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger')!;
    expect(toggle.getAttribute('aria-controls')).toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.focus();
    toggle.click();
    await fixture.whenStable();

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(toggle.getAttribute('aria-controls')).toBe('navbar-mobile-sheet');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    const closeBtn = dialogEl.querySelector<HTMLButtonElement>('button[aria-label="Fechar menu"]');
    expect(closeBtn).not.toBeNull();
    expect(closeBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(closeBtn?.classList.contains('min-w-[44px]')).toBe(true);
    expect(document.activeElement).toBe(closeBtn);

    const links = Array.from(dialogEl.querySelectorAll<HTMLAnchorElement>('a[href]'));
    expect(links.length).toBeGreaterThanOrEqual(4);
  });

  it('traps Tab and Shift+Tab inside the native modal drawer', async () => {
    const toggle = hostEl.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger')!;
    toggle.click();
    await fixture.whenStable();

    const closeBtn = dialogEl.querySelector<HTMLButtonElement>('button[aria-label="Fechar menu"]')!;
    const links = Array.from(dialogEl.querySelectorAll<HTMLAnchorElement>('a[href]'));
    const last = links[links.length - 1];
    expect(last).toBeDefined();
    if (!last) return;

    last.focus();
    const tabForward = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    dialogEl.dispatchEvent(tabForward);
    expect(tabForward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(closeBtn);

    closeBtn.focus();
    const tabBackward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    dialogEl.dispatchEvent(tabBackward);
    expect(tabBackward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('restores focus to menu toggle when closed via internal close button, Escape, or native dialog close', async () => {
    const toggle = hostEl.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger')!;

    // 1. Close via internal close button
    toggle.click();
    await fixture.whenStable();
    const closeBtn = dialogEl.querySelector<HTMLButtonElement>('button[aria-label="Fechar menu"]')!;
    closeBtn.click();
    await fixture.whenStable();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(toggle.getAttribute('aria-controls')).toBeNull();
    expect(document.activeElement).toBe(toggle);

    // 2. Close via Escape key
    toggle.click();
    await fixture.whenStable();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);

    // 3. Close via native dialog close event (e.g., closedby="any" backdrop tap)
    toggle.click();
    await fixture.whenStable();
    dialogEl.removeAttribute('open');
    dialogEl.dispatchEvent(new Event('close'));
    await fixture.whenStable();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });
});
