import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { FavoritesService, LancamentosService, STORAGE_KEY } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { NavbarLinksComponent } from './navbar-links.component';

@Component({ template: '' })
class DummyRouteComponent {}

describe('NavbarLinksComponent native modal drawer lifecycle', () => {
  let fixture: ComponentFixture<NavbarLinksComponent>;
  let component: NavbarLinksComponent;
  let router: Router;
  let hostEl: HTMLElement;
  let dialogEl: HTMLDialogElement;
  let showModalSpy: ReturnType<typeof vi.fn>;
  let closeSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [NavbarLinksComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'lancamentos', component: DummyRouteComponent },
          { path: 'bairros', component: DummyRouteComponent },
        ]),
      ],
    });
    router = TestBed.inject(Router);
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

    const closeBtn = dialogEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar menu de navegação"]',
    );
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

    const closeBtn = dialogEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar menu de navegação"]',
    )!;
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
    const closeBtn = dialogEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar menu de navegação"]',
    )!;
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

  it('navigates immediately via RouterLink and closes the drawer when a mobile link is clicked', async () => {
    const toggle = hostEl.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger')!;
    toggle.click();
    await fixture.whenStable();

    const lancamentosLink = Array.from(dialogEl.querySelectorAll<HTMLAnchorElement>('a')).find(
      (link) => link.textContent?.trim() === 'Lançamentos',
    );
    expect(lancamentosLink).toBeDefined();
    expect(lancamentosLink?.getAttribute('href')).toBe('/lancamentos');

    lancamentosLink!.click();
    await fixture.whenStable();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(router.url).toBe('/lancamentos');
  });

  it('labels the external WhatsApp link as Falar no WhatsApp in both desktop and mobile menus', async () => {
    const desktopLinks = Array.from(
      hostEl.querySelectorAll<HTMLAnchorElement>('nav[data-testid="site-navbar"] a'),
    );
    const desktopWhatsApp = desktopLinks.find(
      (link) => link.textContent?.trim() === 'Falar no WhatsApp',
    );
    expect(desktopWhatsApp).toBeDefined();
    expect(desktopWhatsApp?.getAttribute('target')).toBe('_blank');
    expect(desktopWhatsApp?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(desktopLinks.some((link) => link.textContent?.trim() === 'Contato')).toBe(false);

    const toggle = hostEl.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger')!;
    toggle.click();
    await fixture.whenStable();

    const mobileLinks = Array.from(dialogEl.querySelectorAll<HTMLAnchorElement>('a'));
    const mobileWhatsApp = mobileLinks.find(
      (link) => link.textContent?.trim() === 'Falar no WhatsApp',
    );
    expect(mobileWhatsApp).toBeDefined();
    expect(mobileWhatsApp?.getAttribute('target')).toBe('_blank');
    expect(mobileWhatsApp?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(mobileLinks.some((link) => link.textContent?.trim() === 'Contato')).toBe(false);
  });
});

describe('NavbarLinksComponent saved comparison buttons', () => {
  let fixture: ComponentFixture<NavbarLinksComponent>;
  let component: NavbarLinksComponent;
  let hostEl: HTMLElement;
  let favoritesService: FavoritesService;

  beforeEach(async () => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [NavbarLinksComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'lancamentos', component: DummyRouteComponent },
          { path: 'bairros', component: DummyRouteComponent },
        ]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((item) => item.slug === slug),
            loadLancamentos: vi.fn(() => Promise.resolve(LANCAMENTOS)),
          },
        },
      ],
    });
    favoritesService = TestBed.inject(FavoritesService);
    fixture = TestBed.createComponent(NavbarLinksComponent);
    component = fixture.componentInstance;
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('hides saved buttons when all stored slugs are invalid', async () => {
    favoritesService.addMany(['removed-launch', 'another-removed']);
    await fixture.whenStable();

    expect(component.favoritesCount()).toBe(0);
    expect(hostEl.querySelector('[data-testid="navbar-favorites-desktop"]')).toBeNull();
    expect(hostEl.querySelector('[data-testid="navbar-favorites-mobile"]')).toBeNull();
  });

  it('renders native desktop and mobile comparison buttons with resolved count excluding removed slugs', async () => {
    favoritesService.addMany(['prime-view', 'removed-launch']);
    await fixture.whenStable();

    const desktopBtn = hostEl.querySelector<HTMLButtonElement>(
      '[data-testid="navbar-favorites-desktop"]',
    );
    const mobileBtn = hostEl.querySelector<HTMLButtonElement>(
      '[data-testid="navbar-favorites-mobile"]',
    );

    expect(desktopBtn?.tagName).toBe('BUTTON');
    expect(desktopBtn?.type).toBe('button');
    expect(desktopBtn?.getAttribute('aria-label')).toBe('Comparar 1 lançamento salvo');
    expect(desktopBtn?.textContent).toContain('Comparar');
    expect(desktopBtn?.textContent).toContain('1');

    expect(mobileBtn?.tagName).toBe('BUTTON');
    expect(mobileBtn?.type).toBe('button');
    expect(mobileBtn?.getAttribute('aria-label')).toBe('Comparar 1 lançamento salvo');
    expect(mobileBtn?.textContent).toContain('Comparar');
    expect(mobileBtn?.textContent).toContain('1');
    expect(mobileBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(mobileBtn?.classList.contains('min-w-[44px]')).toBe(true);
    expect(desktopBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(desktopBtn?.classList.contains('min-w-[44px]')).toBe(true);
  });

  it('closes any open mobile navigation drawer and triggers pendingComparisonOpen with opener ref', async () => {
    favoritesService.addMany(['prime-view', 'horizon']);
    await fixture.whenStable();

    const dialogEl = hostEl.querySelector<HTMLDialogElement>('dialog#navbar-mobile-sheet')!;
    dialogEl.showModal = vi.fn(() => dialogEl.setAttribute('open', ''));
    dialogEl.close = vi.fn(() => {
      dialogEl.removeAttribute('open');
      dialogEl.dispatchEvent(new Event('close'));
    });

    const menuToggle = hostEl.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger')!;
    menuToggle.click();
    await fixture.whenStable();
    expect(component.mobileMenuOpen()).toBe(true);

    const mobileBtn = hostEl.querySelector<HTMLButtonElement>(
      '[data-testid="navbar-favorites-mobile"]',
    )!;
    mobileBtn.click();
    await fixture.whenStable();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(favoritesService.pendingComparisonOpen()).toBe(true);
    expect(favoritesService.pendingComparisonOpener()).toBe(mobileBtn);
  });
});

describe('NavbarLinksComponent active route matching and suppression', () => {
  let fixture: ComponentFixture<NavbarLinksComponent>;
  let component: NavbarLinksComponent;
  let router: Router;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [NavbarLinksComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'lancamentos', component: DummyRouteComponent },
          { path: 'lancamentos/:slug', component: DummyRouteComponent },
          { path: 'bairros', component: DummyRouteComponent },
          { path: 'bairros/:slug', component: DummyRouteComponent },
          { path: 'bairros-bh', component: DummyRouteComponent },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NavbarLinksComponent);
    component = fixture.componentInstance;
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('matches section routes on exact and child segment boundaries only', async () => {
    await router.navigateByUrl('/bairros');
    await fixture.whenStable();
    expect(component.isRouteActive({ label: 'Bairros', route: '/bairros' })).toBe(true);

    await router.navigateByUrl('/bairros/estoril?utm=test');
    await fixture.whenStable();
    expect(component.isRouteActive({ label: 'Bairros', route: '/bairros' })).toBe(true);
    const activeDesktop = hostEl.querySelectorAll(
      'nav[data-testid="site-navbar"] a[aria-current="page"]',
    );
    expect(activeDesktop).toHaveLength(1);
    expect(activeDesktop[0]?.textContent?.trim()).toBe('Bairros');

    await router.navigateByUrl('/bairros-bh');
    await fixture.whenStable();
    expect(component.isRouteActive({ label: 'Bairros', route: '/bairros' })).toBe(false);
    expect(
      hostEl.querySelectorAll('nav[data-testid="site-navbar"] a[aria-current="page"]'),
    ).toHaveLength(0);
  });

  it('clears aria-current on desktop and mobile nav links when suppressActiveNav is true', async () => {
    await router.navigateByUrl('/bairros/nao-existe');
    fixture.componentRef.setInput('suppressActiveNav', true);
    await fixture.whenStable();

    expect(component.isRouteActive({ label: 'Bairros', route: '/bairros' })).toBe(false);
    expect(
      hostEl.querySelectorAll('nav[data-testid="site-navbar"] a[aria-current="page"]'),
    ).toHaveLength(0);

    const dialogEl = hostEl.querySelector<HTMLDialogElement>('dialog#navbar-mobile-sheet')!;
    dialogEl.showModal = vi.fn(() => dialogEl.setAttribute('open', ''));
    dialogEl.close = vi.fn(() => {
      dialogEl.removeAttribute('open');
      dialogEl.dispatchEvent(new Event('close'));
    });

    const toggle = hostEl.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger')!;
    toggle.click();
    await fixture.whenStable();

    expect(dialogEl.querySelectorAll('a[aria-current="page"]')).toHaveLength(0);
  });
});
