import { Component, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MAIN_CONTENT_ID } from './layout.constants';
import { NavbarComponent } from './navbar.component';

@Component({
  imports: [NavbarComponent],
  template: `
    <app-navbar [skipTargetId]="targetId" />
    <main [id]="targetId" tabindex="-1">Main content</main>
  `,
})
class NavbarHostComponent {
  targetId = MAIN_CONTENT_ID;
}

describe('NavbarComponent', () => {
  it('targets MAIN_CONTENT_ID by default and moves focus to the main landmark on click', async () => {
    TestBed.configureTestingModule({
      imports: [NavbarHostComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(NavbarHostComponent);
    await fixture.whenStable();

    const skipLink = fixture.nativeElement.querySelector('a.skip-link') as HTMLAnchorElement | null;
    const main = fixture.nativeElement.querySelector('main') as HTMLElement | null;

    expect(skipLink).not.toBeNull();
    expect(main).not.toBeNull();
    expect(skipLink?.getAttribute('href')).toContain(`#${MAIN_CONTENT_ID}`);

    skipLink?.click();
    await fixture.whenStable();

    expect(document.activeElement).toBe(main);
  });

  it('respects a custom skipTargetId input', async () => {
    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(NavbarComponent);
    fixture.componentRef.setInput('skipTargetId', 'custom-target');
    await fixture.whenStable();

    const skipLink = fixture.nativeElement.querySelector('a.skip-link') as HTMLAnchorElement | null;
    expect(skipLink?.getAttribute('href')).toContain('#custom-target');
  });

  it('safely ignores click focus on server platform', async () => {
    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });

    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();

    const skipLink = fixture.nativeElement.querySelector('a.skip-link') as HTMLAnchorElement | null;
    expect(() => skipLink?.click()).not.toThrow();
  });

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
