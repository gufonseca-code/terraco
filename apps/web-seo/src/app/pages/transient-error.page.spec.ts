import {
  Component,
  PLATFORM_ID,
  RESPONSE_INIT,
  provideZonelessChangeDetection,
} from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { MAIN_CONTENT_ID, PageShellComponent } from '../components/layout/page-shell.component';
import { SeoService } from '../core/seo.service';
import {
  TransientErrorContentComponent,
  TransientErrorPageComponent,
} from './transient-error.page';

@Component({
  imports: [PageShellComponent, TransientErrorContentComponent],
  template: `
    <app-page-shell>
      <app-transient-error-content />
    </app-page-shell>
  `,
})
class EmbeddedTransientErrorHostComponent {}

describe('TransientErrorPageComponent', () => {
  it('renders a single canonical main landmark, Portuguese recovery copy without jargon, and emits retry on click', async () => {
    const updateTransientErrorMeta = vi.fn();

    TestBed.configureTestingModule({
      imports: [TransientErrorPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SeoService, useValue: { updateTransientErrorMeta } },
      ],
    });

    const fixture = TestBed.createComponent(TransientErrorPageComponent);
    const retrySpy = vi.fn();
    fixture.componentInstance.retry.subscribe(retrySpy);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const mains = root.querySelectorAll('main');
    expect(mains.length).toBe(1);
    expect(mains[0]?.id).toBe(MAIN_CONTENT_ID);
    expect(root.querySelectorAll('header[data-testid="site-header"]').length).toBe(1);
    expect(root.querySelectorAll('footer#contato').length).toBe(1);

    expect(root.querySelector('h1')?.textContent?.trim()).toBe(
      'Não foi possível carregar esta página agora',
    );
    expect(root.textContent).not.toMatch(/firestore|timeout|\b503\b/i);
    expect(updateTransientErrorMeta).toHaveBeenCalledTimes(1);

    const retryButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((btn) =>
      btn.textContent?.includes('Tentar novamente'),
    );
    expect(retryButton).toBeDefined();
    retryButton?.click();
    expect(retrySpy).toHaveBeenCalledTimes(1);

    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('main a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/lancamentos');
    expect(links).toContain('/');
    expect(links).toContain('/bairros');
  });

  it('sets HTTP 503 Service Unavailable on RESPONSE_INIT when rendered on the server', async () => {
    const responseInit: ResponseInit = {};
    const updateTransientErrorMeta = vi.fn();

    TestBed.configureTestingModule({
      imports: [TransientErrorPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: RESPONSE_INIT, useValue: responseInit },
        { provide: SeoService, useValue: { updateTransientErrorMeta } },
      ],
    });

    const fixture = TestBed.createComponent(TransientErrorPageComponent);
    await fixture.whenStable();

    expect(responseInit.status).toBe(503);
    expect(responseInit.statusText).toBe('Service Unavailable');
    expect(updateTransientErrorMeta).toHaveBeenCalledTimes(1);
  });

  it('does not duplicate header, main, or footer landmarks when embedded inside a page shell', async () => {
    TestBed.configureTestingModule({
      imports: [EmbeddedTransientErrorHostComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(EmbeddedTransientErrorHostComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('main').length).toBe(1);
    expect(root.querySelectorAll('header[data-testid="site-header"]').length).toBe(1);
    expect(root.querySelectorAll('footer#contato').length).toBe(1);
  });

  it('suppresses active navbar highlights when rendered on a section child route', async () => {
    TestBed.configureTestingModule({
      imports: [TransientErrorPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: '**', component: TransientErrorPageComponent }]),
        { provide: SeoService, useValue: { updateTransientErrorMeta: vi.fn() } },
      ],
    });

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/lancamentos/nao-existe');

    const fixture = TestBed.createComponent(TransientErrorPageComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(
      root.querySelectorAll('nav[data-testid="site-navbar"] a[aria-current="page"]'),
    ).toHaveLength(0);
  });
});
