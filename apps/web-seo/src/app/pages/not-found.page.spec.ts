import { Component, input, provideZonelessChangeDetection } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { PrimeViewLandingComponent } from '../components/launches/prime-view-landing.component';
import { MAIN_CONTENT_ID, PageShellComponent } from '../components/layout/page-shell.component';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { renderComponentForSsrHydration } from '../testing/ssr-hydration-test.utils';
import { LancamentoDetailPageComponent } from './lancamento-detail.page';
import { NotFoundContentComponent, NotFoundPageComponent } from './not-found.page';

@Component({
  selector: 'app-prime-view-landing',
  template: '{{ throwError() }}',
})
class ThrowingPrimeViewLandingComponent {
  readonly item = input.required<Lancamento>();

  protected throwError(): never {
    throw new Error('Simulated render failure');
  }
}

@Component({
  imports: [PageShellComponent, NotFoundContentComponent],
  template: `
    <app-page-shell>
      <app-not-found-content />
    </app-page-shell>
  `,
})
class EmbeddedErrorFallbackHostComponent {}

describe('NotFoundPageComponent', () => {
  it('renders a single canonical main landmark with header and footer by default', async () => {
    TestBed.configureTestingModule({
      imports: [NotFoundPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(NotFoundPageComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const mains = root.querySelectorAll('main');
    expect(mains.length).toBe(1);
    expect(mains[0]?.id).toBe(MAIN_CONTENT_ID);
    expect(mains[0]?.getAttribute('tabindex')).toBe('-1');
    expect(root.querySelectorAll('header[data-testid="site-header"]').length).toBe(1);
    expect(root.querySelectorAll('footer#contato').length).toBe(1);
    const heading = root.querySelector('h1');
    expect(heading?.textContent?.trim()).toBe('404');
    expect(heading?.classList.contains('type-display-lg')).toBe(true);
    const heroContainer = heading?.parentElement;
    expect(heroContainer?.querySelector('h2')).toBeNull();
    expect(heroContainer?.querySelector('p.type-body-md')?.textContent?.trim()).toContain(
      'Esta página não foi encontrada.',
    );
  });

  it('does not duplicate header, main, or footer landmarks when embedded in a page shell error fallback', async () => {
    TestBed.configureTestingModule({
      imports: [EmbeddedErrorFallbackHostComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(EmbeddedErrorFallbackHostComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const mains = root.querySelectorAll('main');
    expect(mains.length).toBe(1);
    expect(mains[0]?.id).toBe(MAIN_CONTENT_ID);
    expect(root.querySelectorAll('header[data-testid="site-header"]').length).toBe(1);
    expect(root.querySelectorAll('footer#contato').length).toBe(1);
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('404');
  });

  it('renders only one main landmark when @error triggers inside LancamentoDetailPageComponent', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sampleLaunch = LANCAMENTOS[0]!;

    try {
      TestBed.configureTestingModule({
        imports: [LancamentoDetailPageComponent],
        deferBlockBehavior: DeferBlockBehavior.Playthrough,
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([]),
          {
            provide: LancamentosService,
            useValue: {
              lancamentos: () => [sampleLaunch],
              isLoadingDetail: () => false,
              getBySlug: () => sampleLaunch,
              getDetailStatus: () => 'loaded',
              retryBySlug: () => Promise.resolve(sampleLaunch),
            },
          },
        ],
      }).overrideComponent(LancamentoDetailPageComponent, {
        remove: { imports: [PrimeViewLandingComponent] },
        add: { imports: [ThrowingPrimeViewLandingComponent] },
      });

      const fixture = TestBed.createComponent(LancamentoDetailPageComponent);
      fixture.componentRef.setInput('slug', 'prime-view');
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      const mains = root.querySelectorAll('main');
      expect(mains.length).toBe(1);
      expect(mains[0]?.id).toBe(MAIN_CONTENT_ID);
      expect(root.querySelectorAll('header[data-testid="site-header"]').length).toBe(1);
      expect(root.querySelectorAll('footer#contato').length).toBe(1);
      expect(root.querySelector('app-transient-error-page')).not.toBeNull();
      expect(root.querySelector('h1')?.textContent?.trim()).toBe(
        'Não foi possível carregar esta página agora',
      );
      expect(root.textContent).toContain('Tentar novamente');
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('preserves footer HTML and deferred hydration boundaries in SSR output', async () => {
    const { html, deferData } = await renderComponentForSsrHydration(NotFoundPageComponent, {
      document:
        '<!doctype html><html><body><app-not-found-page></app-not-found-page></body></html>',
      url: '/',
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SeoService, useValue: { updateNotFoundMeta: () => undefined } },
      ],
    });

    expect(html).toContain('404');
    expect(html).toContain('id="contato"');
    expect(html).toMatch(/<app-footer\b[^>]*ngb="d\d+"/);
    expect(Object.keys(deferData)).toHaveLength(2);
  });

  it('suppresses active navbar highlights when rendered on a section child route', async () => {
    TestBed.configureTestingModule({
      imports: [NotFoundPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: '**', component: NotFoundPageComponent }]),
      ],
    });

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/bairros/nao-existe');

    const fixture = TestBed.createComponent(NotFoundPageComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(
      root.querySelectorAll('nav[data-testid="site-navbar"] a[aria-current="page"]'),
    ).toHaveLength(0);
  });
});
