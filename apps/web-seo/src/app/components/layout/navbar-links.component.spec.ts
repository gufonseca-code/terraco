import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NavbarLinksComponent } from './navbar-links.component';

describe('NavbarLinksComponent mobile drawer focus lifecycle', () => {
  let fixture: ComponentFixture<NavbarLinksComponent>;
  let component: NavbarLinksComponent;
  let hostEl: HTMLElement;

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
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('moves focus into the first link when opening and marks the sheet aria-modal="true"', async () => {
    const toggle = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-controls="navbar-mobile-sheet"]',
    )!;
    toggle.focus();
    toggle.click();
    await fixture.whenStable();

    const sheet = hostEl.querySelector<HTMLElement>('#navbar-mobile-sheet');
    expect(sheet).not.toBeNull();
    expect(sheet?.getAttribute('aria-modal')).toBe('true');

    const links = Array.from(sheet!.querySelectorAll<HTMLAnchorElement>('a[href]'));
    expect(links.length).toBeGreaterThan(1);
    expect(document.activeElement).toBe(links[0]);
  });

  it('traps Tab and Shift+Tab inside the mobile drawer', async () => {
    const toggle = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-controls="navbar-mobile-sheet"]',
    )!;
    toggle.click();
    await fixture.whenStable();

    const sheet = hostEl.querySelector<HTMLElement>('#navbar-mobile-sheet')!;
    const links = Array.from(sheet.querySelectorAll<HTMLAnchorElement>('a[href]'));
    const first = links[0];
    const last = links[links.length - 1];
    expect(first).toBeDefined();
    expect(last).toBeDefined();
    if (!first || !last) return;

    last.focus();
    const tabForward = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    sheet.dispatchEvent(tabForward);
    expect(tabForward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    first.focus();
    const tabBackward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    sheet.dispatchEvent(tabBackward);
    expect(tabBackward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('returns focus to menu toggle on Escape and toggle close, but not on outside click', async () => {
    const toggle = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-controls="navbar-mobile-sheet"]',
    )!;
    toggle.click();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);

    // Reopen and close via toggle button
    toggle.click();
    await fixture.whenStable();
    expect(component.mobileMenuOpen()).toBe(true);

    toggle.click();
    await fixture.whenStable();
    expect(component.mobileMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);

    // Reopen and click outside — should not pull focus back to toggle
    const outsideButton = document.createElement('button');
    document.body.appendChild(outsideButton);
    try {
      toggle.click();
      await fixture.whenStable();
      outsideButton.focus();
      outsideButton.click();
      await fixture.whenStable();

      expect(component.mobileMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(outsideButton);
    } finally {
      outsideButton.remove();
    }
  });
});
