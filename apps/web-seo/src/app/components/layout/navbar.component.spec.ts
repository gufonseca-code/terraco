import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NavbarComponent } from './navbar.component';

describe('NavbarComponent', () => {
  it('uses an opaque bg-canvas surface with hairline border and no backdrop-blur when scrolled', async () => {
    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();
    fixture.componentInstance.isScrolled.set(true);
    await fixture.whenStable();

    const header = fixture.nativeElement.querySelector(
      'header[data-testid="site-header"]',
    ) as HTMLElement | null;
    expect(header).not.toBeNull();
    expect(header?.classList.contains('bg-canvas')).toBe(true);
    expect(header?.classList.contains('border-border-subtle')).toBe(true);
    expect(header?.classList.contains('bg-canvas/90')).toBe(false);
    expect(header?.classList.contains('backdrop-blur-md')).toBe(false);
  });
});
