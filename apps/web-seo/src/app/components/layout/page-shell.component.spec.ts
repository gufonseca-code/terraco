import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MAIN_CONTENT_ID, PageShellComponent } from './page-shell.component';

@Component({
  imports: [PageShellComponent],
  template: `
    <app-page-shell [animateLogo]="animateLogo" [mainClass]="mainClass">
      <section data-testid="projected-content">Page body</section>
    </app-page-shell>
  `,
})
class PageShellHostComponent {
  animateLogo = true;
  mainClass = 'flex min-h-dvh flex-1 flex-col';
}

describe('PageShellComponent', () => {
  it('renders navbar, canonical main landmark with scroll margin, projected content, and footer', async () => {
    TestBed.configureTestingModule({
      imports: [PageShellHostComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(PageShellHostComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const mains = root.querySelectorAll('main');
    const headers = root.querySelectorAll('header[data-testid="site-header"]');
    const footers = root.querySelectorAll('footer#contato');
    const projected = root.querySelector('[data-testid="projected-content"]');

    expect(headers.length).toBe(1);
    expect(mains.length).toBe(1);
    expect(footers.length).toBe(1);
    expect(projected?.textContent?.trim()).toBe('Page body');

    const main = mains[0] as HTMLElement;
    expect(main.id).toBe(MAIN_CONTENT_ID);
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(main.classList.contains('scroll-mt-20')).toBe(true);
    expect(main.classList.contains('min-h-dvh')).toBe(true);

    const skipLink = root.querySelector('a.skip-link') as HTMLAnchorElement | null;
    expect(skipLink?.getAttribute('href')).toContain(`#${MAIN_CONTENT_ID}`);

    skipLink?.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(main);
  });
});
