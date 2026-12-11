import { Component, provideZonelessChangeDetection } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { renderComponentForSsrHydration } from '../../testing/ssr-hydration-test.utils';
import { MAIN_CONTENT_ID, PageShellComponent } from './page-shell.component';

@Component({
  selector: 'app-page-shell-host',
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
  it('renders navbar, canonical main landmark without hardcoded scroll-mt, projected content, and footer', async () => {
    TestBed.configureTestingModule({
      imports: [PageShellHostComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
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
    expect(main.className).not.toMatch(/scroll-mt-/);
    expect(main.classList.contains('min-h-dvh')).toBe(true);

    const skipLink = root.querySelector('a.skip-link') as HTMLAnchorElement | null;
    expect(skipLink?.getAttribute('href')).toContain(`#${MAIN_CONTENT_ID}`);

    skipLink?.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(main);

    const footerLinks = Array.from(footers[0]?.querySelectorAll('a') ?? []);
    const lancamentosCta = footerLinks.find((link) => link.textContent?.trim() === 'Lançamentos');
    const whatsappCta = footerLinks.find(
      (link) => link.textContent?.trim() === 'Falar no WhatsApp',
    );

    expect(lancamentosCta).toBeDefined();
    expect(lancamentosCta?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(lancamentosCta?.classList.contains('bg-surface-container')).toBe(true);
    expect(lancamentosCta?.classList.contains('bg-canvas')).toBe(false);
    expect(lancamentosCta?.classList.contains('hover:bg-surface')).toBe(false);

    expect(whatsappCta).toBeDefined();
    expect(whatsappCta?.classList.contains('terraco-btn')).toBe(true);
    expect(whatsappCta?.classList.contains('bg-action')).toBe(true);
    expect(whatsappCta?.classList.contains('text-white')).toBe(true);
    expect(whatsappCta?.classList.contains('bg-canvas')).toBe(false);
    expect(whatsappCta?.classList.contains('hover:bg-surface')).toBe(false);
    expect(whatsappCta?.classList.contains('text-ink')).toBe(false);
  });

  it('emits incremental hydration boundaries for footer (viewport/interaction) and cobogo backdrop (hydrate never) in SSR HTML', async () => {
    const { html, deferData } = await renderComponentForSsrHydration(PageShellHostComponent, {
      document:
        '<!doctype html><html><body><app-page-shell-host></app-page-shell-host></body></html>',
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    expect(html).toContain('id="contato"');
    expect(html).toContain('<app-footer-cobogo-backdrop');
    expect(html).toContain('src="/images/footer-cobogo-backdrop.svg"');
    expect(html).toContain('loading="lazy"');
    expect(html).not.toContain('id="fc-cobogo-tile"');
    expect(html).toMatch(/<app-footer\b[^>]*ngb="d\d+"/);

    const deferEntries = Object.entries(deferData);
    expect(deferEntries).toHaveLength(2);

    const footerEntry = deferEntries.find(([, entry]) => !entry.p);
    const backdropEntry = deferEntries.find(([, entry]) => entry.p === footerEntry?.[0]);
    expect(footerEntry).toBeDefined();
    expect(footerEntry?.[1].t?.length).toBeGreaterThan(0);
    expect(backdropEntry).toBeDefined();
    expect(backdropEntry?.[1].t).toBeUndefined();
  });
});
