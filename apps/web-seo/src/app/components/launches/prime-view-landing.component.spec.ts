import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { LANCAMENTOS, LancamentosService } from '../../core';
import { PrimeViewLandingComponent } from './prime-view-landing.component';

class MockIntersectionObserver implements IntersectionObserver {
  static instances: MockIntersectionObserver[] = [];

  readonly root: Element | Document | null = null;
  readonly rootMargin: string;
  readonly scrollMargin = '0px';
  readonly thresholds: readonly number[];
  readonly observed = new Set<Element>();
  disconnected = false;

  constructor(
    private readonly callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.rootMargin = options?.rootMargin ?? '';
    const threshold = options?.threshold ?? 0;
    this.thresholds = Array.isArray(threshold) ? threshold : [threshold];
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.add(target);
  }

  unobserve(target: Element): void {
    this.observed.delete(target);
  }

  disconnect(): void {
    this.disconnected = true;
    this.observed.clear();
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  trigger(entries: Partial<IntersectionObserverEntry>[]): void {
    this.callback(entries as IntersectionObserverEntry[], this);
  }
}

describe('PrimeViewLandingComponent', () => {
  let fixture: ComponentFixture<PrimeViewLandingComponent>;
  let component: PrimeViewLandingComponent;
  let lancamentosSignal: ReturnType<typeof signal<typeof LANCAMENTOS>>;
  let originalIntersectionObserver: typeof globalThis.IntersectionObserver | undefined;
  let originalWindowScrollTo: typeof window.scrollTo;

  beforeEach(() => {
    MockIntersectionObserver.instances = [];
    lancamentosSignal = signal(LANCAMENTOS);
    originalIntersectionObserver = globalThis.IntersectionObserver;
    originalWindowScrollTo = window.scrollTo;

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn(() => ({
        matches: false,
        media: '',
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      })),
    });

    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      value: MockIntersectionObserver,
    });

    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      value: vi.fn(),
    });

    if (typeof Element.prototype.scrollTo !== 'function') {
      Element.prototype.scrollTo = () => undefined;
    }

    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal.asReadonly(),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PrimeViewLandingComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      value: originalIntersectionObserver,
    });
    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      value: originalWindowScrollTo,
    });
  });

  function findScrollSpyObservers(): MockIntersectionObserver[] {
    return MockIntersectionObserver.instances.filter(
      (instance) => instance.rootMargin === '-18% 0px -62% 0px',
    );
  }

  it('prepends cover.webp at index 0 without duplication and excludes cover from heroSecondaryImages across all 4 launches', async () => {
    for (const slug of ['prime-view', 'upside-square', 'horizon', 'brumadinho-165']) {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const gallery = component.galleryImages();
      expect(gallery[0]?.url).toBe(launch.imagem);

      const coverCount = gallery.filter((media) => media.url === launch.imagem).length;
      expect(coverCount).toBe(1);

      const secondary = component.heroSecondaryImages();
      expect(secondary.some((media) => media.url === launch.imagem)).toBe(false);
    }
  });

  it('renders a single consolidated hero gallery button whose aria-label starts with its visible count text', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const expectedCountLabel = component.heroGalleryCountLabel();
    const expectedAriaLabel = `${expectedCountLabel}, abrir galeria de imagens de Prime View`;
    const heroButtons = fixture.nativeElement.querySelectorAll(
      `button[aria-label="${expectedAriaLabel}"]`,
    ) as NodeListOf<HTMLButtonElement>;

    expect(heroButtons.length).toBe(1);
    const visibleText = heroButtons[0].textContent?.trim() ?? '';
    expect(visibleText).toBe(expectedCountLabel);
    expect(heroButtons[0].getAttribute('aria-label')?.startsWith(visibleText)).toBe(true);
  });

  it('renders a single compact hero status notice and prior-reference price label for expired Upside Square table', async () => {
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upsideSquare);
    await fixture.whenStable();

    const priceMetric = component.heroMetrics().find((m) => m.label.startsWith('A partir de'));
    expect(priceMetric?.label).toBe('A partir de (ref. anterior)');
    expect(priceMetric?.highlight).toBe(false);
    expect(priceMetric?.muted).toBe(true);

    const statusNotices = fixture.nativeElement.querySelectorAll(
      'app-expired-table-notice [role="status"]',
    ) as NodeListOf<HTMLElement>;
    expect(statusNotices.length).toBe(1);

    const heroNotice = fixture.nativeElement.querySelector(
      '[data-testid="hero-expired-table-notice"]',
    ) as HTMLElement | null;
    expect(heroNotice).not.toBeNull();
    expect(heroNotice?.getAttribute('role')).toBe('status');
    expect(heroNotice?.textContent).toContain('Tabela nº 03/2026');
    expect(heroNotice?.textContent).toContain('30/11/2026');

    const heroWhatsapp = fixture.nativeElement.querySelector(
      '[data-testid="hero-expired-table-whatsapp"]',
    ) as HTMLAnchorElement | null;
    expect(heroWhatsapp?.href).toContain('wa.me/');
    expect(new URL(heroWhatsapp!.href).searchParams.get('text')).toContain('30/11/2026');

    const plantasSection = fixture.nativeElement.querySelector('#plantas') as HTMLElement | null;
    expect(plantasSection?.querySelectorAll('[role="status"]').length ?? 0).toBe(0);
  });

  it('renders no expiration notices and preserves A partir de label for launches with valid future tables', async () => {
    for (const slug of ['prime-view', 'horizon']) {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const priceMetric = component.heroMetrics().find((m) => m.label.startsWith('A partir de'));
      expect(priceMetric?.label).toBe('A partir de');
      expect(priceMetric?.highlight).toBe(true);

      expect(
        fixture.nativeElement.querySelector('[data-testid="hero-expired-table-notice"]'),
      ).toBeNull();
    }
  });

  it('keeps #plantas on a single stable scroll-mt-36 wrapper and unifies sibling section scroll margins', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    const plantasNodes = root.querySelectorAll('#plantas');
    expect(plantasNodes.length).toBe(1);
    expect(plantasNodes[0].className).toContain('scroll-mt-36');

    for (const id of ['sobre', 'pilares', 'entorno', 'galeria', 'outros-lancamentos']) {
      const section = root.querySelector(`#${id}`);
      expect(section?.className, `Expected #${id} to have scroll-mt-36`).toContain('scroll-mt-36');
    }

    expect(root.querySelector('#condicoes')).toBeNull();
    expect(root.querySelector('a[data-section-id="condicoes"]')).toBeNull();
    expect(root.querySelector('#simulador')).toBeNull();
    expect(root.querySelector('app-launch-simulator')).toBeNull();
  });

  it('renders inline Condições comerciais and Avisos legais on Brumadinho 165 above the closing WhatsApp band while keeping #simulador absent', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('a[data-section-id="condicoes"]')).toBeNull();
    expect(root.querySelector('#condicoes')).toBeNull();
    expect(root.querySelector('#benchmark-heading')).toBeNull();
    expect(root.querySelector('#simulador')).toBeNull();
    expect(root.querySelector('app-launch-simulator')).toBeNull();

    const band = root.querySelector(
      '[data-testid="launch-conditions-disclaimers"]',
    ) as HTMLElement | null;
    expect(band).not.toBeNull();
    expect(band?.getAttribute('aria-label')).toBe('Condições e avisos');

    const conditionsHeading = band?.querySelector('#special-conditions-heading');
    expect(conditionsHeading?.textContent?.trim()).toBe('Condições comerciais');
    const legalHeading = band?.querySelector('#legal-notices-heading');
    expect(legalHeading?.textContent?.trim()).toBe('Avisos legais');

    const lists = band?.querySelectorAll('ul') ?? [];
    expect(lists.length).toBe(2);
    expect(lists[0].querySelectorAll('li').length).toBe(brumadinho.condicoesEspeciais!.length);
    expect(lists[1].querySelectorAll('li').length).toBe(brumadinho.avisosLegais!.length);

    for (const condition of brumadinho.condicoesEspeciais!) {
      expect(lists[0].textContent).toContain(condition);
    }
    for (const notice of brumadinho.avisosLegais!) {
      expect(lists[1].textContent).toContain(notice);
    }

    const whatsappBand = root.querySelector('#launch-whatsapp-band-heading')!;
    expect(
      Boolean(band!.compareDocumentPosition(whatsappBand) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
  });

  it('renders only Condições comerciais on Upside Square and omits the band on launches without conditions or legal notices', async () => {
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upsideSquare);
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    const band = root.querySelector(
      '[data-testid="launch-conditions-disclaimers"]',
    ) as HTMLElement | null;
    expect(band).not.toBeNull();
    expect(band?.querySelector('#special-conditions-heading')?.textContent?.trim()).toBe(
      'Condições comerciais',
    );
    expect(band?.querySelector('#legal-notices-heading')).toBeNull();
    const conditionItems = band?.querySelectorAll('ul li') ?? [];
    expect(conditionItems.length).toBe(upsideSquare.condicoesEspeciais!.length);
    for (const condition of upsideSquare.condicoesEspeciais!) {
      expect(band?.textContent).toContain(condition);
    }

    for (const slug of ['prime-view', 'horizon']) {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      expect(root.querySelector('[data-testid="launch-conditions-disclaimers"]')).toBeNull();
    }
  });

  it('keeps the original IntersectionObserver connected when deferred sections hydrate inside #plantas and updates activeSection', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const initialObservers = findScrollSpyObservers();
    expect(initialObservers.length).toBeGreaterThanOrEqual(1);
    const firstObserver = initialObservers.at(-1)!;

    const plantasEl = fixture.nativeElement.querySelector('#plantas') as HTMLElement;
    expect(firstObserver.observed.has(plantasEl)).toBe(true);

    // Simulate @defer replacing placeholder content inside the stable #plantas wrapper
    const hydratedContent = document.createElement('section');
    hydratedContent.innerHTML = '<h2 id="floor-plans-heading">Plantas e tipologias</h2>';
    plantasEl.appendChild(hydratedContent);

    await Promise.resolve();
    await fixture.whenStable();

    const updatedObservers = findScrollSpyObservers();
    expect(updatedObservers.length).toBe(initialObservers.length);
    expect(firstObserver.disconnected).toBe(false);
    expect(firstObserver.observed.has(plantasEl)).toBe(true);

    firstObserver.trigger([
      {
        target: plantasEl,
        isIntersecting: true,
        boundingClientRect: { top: 180 } as DOMRectReadOnly,
      },
    ]);
    await fixture.whenStable();

    expect(component.activeSection()).toBe('plantas');
    const plantasPill = fixture.nativeElement.querySelector(
      'a[data-section-id="plantas"]',
    ) as HTMLAnchorElement;
    expect(plantasPill.getAttribute('aria-current')).toBe('true');
  });

  it('does not rebuild IntersectionObserver when switching pilares or entorno travel modes', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const initialObservers = findScrollSpyObservers();
    expect(initialObservers.length).toBeGreaterThanOrEqual(1);
    const activeObserver = initialObservers.at(-1)!;

    const nextPilar = component.pilaresList().find((p) => p.id !== component.activePilar()?.id);
    expect(nextPilar).toBeDefined();
    component.selectPilar(nextPilar!.id);
    await fixture.whenStable();

    component.setEntornoMode('carro');
    await fixture.whenStable();

    component.setEntornoMode('a-pe');
    await fixture.whenStable();

    expect(findScrollSpyObservers().length).toBe(initialObservers.length);
    expect(activeObserver.disconnected).toBe(false);
  });

  it('rebinds IntersectionObserver when otherLaunches populates asynchronously', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    lancamentosSignal.set([primeView]);
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('#outros-lancamentos')).toBeNull();
    const beforeObservers = findScrollSpyObservers();
    const initialObserver = beforeObservers.at(-1)!;
    expect(initialObserver.disconnected).toBe(false);

    lancamentosSignal.set(LANCAMENTOS);
    await fixture.whenStable();

    const outrosEl = fixture.nativeElement.querySelector('#outros-lancamentos') as HTMLElement;
    expect(outrosEl).not.toBeNull();

    const afterObservers = findScrollSpyObservers();
    expect(afterObservers.length).toBeGreaterThan(beforeObservers.length);
    expect(initialObserver.disconnected).toBe(true);
    expect(afterObservers.at(-1)!.observed.has(outrosEl)).toBe(true);
  });

  it('rebinds IntersectionObserver when item input changes to another launch slug', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;

    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const beforeObservers = findScrollSpyObservers();
    const primeObserver = beforeObservers.at(-1)!;
    expect(primeObserver.disconnected).toBe(false);

    fixture.componentRef.setInput('item', upsideSquare);
    await fixture.whenStable();

    const afterObservers = findScrollSpyObservers();
    expect(afterObservers.length).toBeGreaterThan(beforeObservers.length);
    expect(primeObserver.disconnected).toBe(true);

    const upsideObserver = afterObservers.at(-1)!;
    const plantasEl = fixture.nativeElement.querySelector('#plantas') as HTMLElement;
    expect(upsideObserver.observed.has(plantasEl)).toBe(true);
  });

  it('triggers forceHydrateFloorPlans and uses dynamic sectionNav bottom + 16 offset in scrollToSection', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    expect(component.forceHydrateFloorPlans()).toBe(false);

    const navEl = fixture.nativeElement.querySelector(
      'nav[aria-label="Seções do empreendimento"]',
    ) as HTMLElement;
    const plantasEl = fixture.nativeElement.querySelector('#plantas') as HTMLElement;

    vi.spyOn(navEl, 'getBoundingClientRect').mockReturnValue({
      top: 76,
      bottom: 128,
      height: 52,
      left: 0,
      right: 1200,
      width: 1200,
      x: 0,
      y: 76,
      toJSON: () => ({}),
    });
    vi.spyOn(plantasEl, 'getBoundingClientRect').mockReturnValue({
      top: 1200,
      bottom: 2132,
      height: 932,
      left: 0,
      right: 1200,
      width: 1200,
      x: 0,
      y: 1200,
      toJSON: () => ({}),
    });

    const mockEvent = new MouseEvent('click', { cancelable: true });
    component.scrollToSection(mockEvent, 'plantas');

    expect(mockEvent.defaultPrevented).toBe(true);
    expect(component.forceHydrateFloorPlans()).toBe(true);
    expect(component.activeSection()).toBe('plantas');
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 1200 - (128 + 16),
      behavior: 'smooth',
    });
    expect(plantasEl.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(plantasEl);
  });

  it('uses auto scrolling when prefers-reduced-motion is enabled', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      })),
    });

    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const plantasEl = fixture.nativeElement.querySelector('#plantas') as HTMLElement;
    vi.spyOn(plantasEl, 'getBoundingClientRect').mockReturnValue({
      top: 1000,
      bottom: 1932,
      height: 932,
      left: 0,
      right: 1200,
      width: 1200,
      x: 0,
      y: 1000,
      toJSON: () => ({}),
    });

    component.scrollToSection(new MouseEvent('click', { cancelable: true }), 'plantas');

    expect(window.scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({
        behavior: 'auto',
      }),
    );
  });

  it('renders Brumadinho 165 updated BMO table price, areas, parking, and availability', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('312.000');
    expect(text).toContain('Tabela BMO Participações, sujeita a alteração');
    expect(text).toContain('28,11 a 43,20 m²');
    expect(text).toContain('12 de 31 unidades disponíveis');
    expect(text).toContain('Investidores');
    expect(text).not.toContain('10.456');
    expect(text).not.toContain('298.000');
    const startingPriceMetric = component.heroMetrics().find((m) => m.label === 'A partir de');
    expect(startingPriceMetric?.value).toMatch(/R\$\s*312\.000/);
  });

  it('renders the hero rentability card and mobile snap gallery for Brumadinho 165', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    const card = root.querySelector('[data-testid="hero-rentability-card"]');
    expect(card).not.toBeNull();
    const cardText = card?.textContent ?? '';
    expect(cardText).toContain('Rentabilidade estimada');
    expect(cardText).toContain('≈8,5% ao ano bruto');
    expect(cardText).toContain('Locação tradicional, studio base');
    expect(cardText).toContain('2.200/mês');
    expect(cardText).toContain('Com vaga de carro');
    expect(cardText).toContain('2.500/mês');
    expect(cardText).toContain('312.000, bruto');
    expect(cardText).toContain('sem garantia de rentabilidade');

    const mobileGallery = root.querySelector('[data-testid="hero-mobile-gallery"]');
    expect(mobileGallery).not.toBeNull();
    expect(mobileGallery?.querySelectorAll('img').length).toBe(3);

    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    expect(root.querySelector('[data-testid="hero-rentability-card"]')).toBeNull();
    expect(root.querySelector('[data-testid="hero-mobile-gallery"]')).toBeNull();
  });

  it('renders the main hero CTA as a WhatsApp link with exact quoted preview directly below across all launches', async () => {
    for (const launch of LANCAMENTOS) {
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const heroCta = fixture.nativeElement.querySelector(
        '[data-testid="hero-whatsapp-cta"]',
      ) as HTMLAnchorElement | null;
      const heroPreview = fixture.nativeElement.querySelector(
        '[data-testid="hero-whatsapp-preview"]',
      ) as HTMLElement | null;

      expect(heroCta).not.toBeNull();
      expect(heroPreview).not.toBeNull();
      expect(heroCta?.getAttribute('href')).toMatch(/^https:\/\/wa\.me\//);
      expect(heroCta?.getAttribute('target')).toBe('_blank');
      expect(heroCta?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(heroCta?.textContent?.trim()).toBe('Receber plantas e condições no WhatsApp');

      const expectedMessage =
        launch.whatsappMensagem ||
        `Oi! Gostaria de receber mais informações sobre o ${launch.nome} (${launch.bairro}).`;
      const decodedText = new URL(heroCta!.href).searchParams.get('text');
      expect(decodedText).toBe(expectedMessage);
      expect(component.primaryWhatsappMessage()).toBe(expectedMessage);
      expect(heroPreview!.textContent?.trim()).toBe(`“${decodedText}”`);
      expect(
        Boolean(heroCta!.compareDocumentPosition(heroPreview!) & Node.DOCUMENT_POSITION_FOLLOWING),
      ).toBe(true);
    }
  });

  it('keeps launch-whatsapp-preview identical to the encoded wa.me text across all bottom band intents', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    for (const option of component.intentOptions) {
      component.selectIntent(option.key);
      await fixture.whenStable();

      const preview = fixture.nativeElement.querySelector(
        '[data-testid="launch-whatsapp-preview"]',
      ) as HTMLElement | null;
      const handoff = preview?.closest('app-whatsapp-handoff');
      const link = handoff?.querySelector('a') as HTMLAnchorElement | null;

      expect(preview).not.toBeNull();
      expect(link).not.toBeNull();

      const decodedText = new URL(link!.href).searchParams.get('text');
      expect(decodedText).toBe(component.selectedIntentMessage());
      expect(preview!.textContent?.trim()).toBe(`“${decodedText}”`);
    }
  });

  it('orders Brumadinho 165 sections for investors and renders "Quem procura este studio" only when data-driven', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    const quemProcura = root.querySelector('[data-testid="quem-procura-section"]');
    expect(quemProcura).not.toBeNull();
    const quemProcuraText = quemProcura?.textContent ?? '';
    expect(quemProcuraText).toContain('Quem procura este studio');
    expect(quemProcuraText).toContain('Demanda potencial');
    expect(quemProcuraText).toContain('ainda a validar com hospitais, empresas e operadoras');
    expect(quemProcuraText).toContain('Acompanhantes de pacientes e profissionais de saúde');
    expect(quemProcuraText).toContain('Profissionais temporários e equipes em contratos curtos');
    expect(quemProcuraText).toContain('Moradores individuais e pessoas em transição residencial');
    expect(quemProcuraText).not.toContain('344');
    expect(quemProcuraText).not.toContain('37%');
    expect(quemProcuraText).not.toContain('R$');
    expect(quemProcura?.querySelectorAll('li').length).toBe(3);

    const orderedSelectors = [
      '[data-testid="hero-rentability-card"]',
      '#sobre',
      '#demanda',
      '#quem-procura',
      '#pilares',
      '#entorno',
      '#plantas',
      '#galeria',
      '#launch-whatsapp-band-heading',
    ];
    const elements = orderedSelectors.map((selector) => {
      const el = root.querySelector(selector);
      expect(el, `Expected ${selector} to exist`).not.toBeNull();
      return el!;
    });
    for (let i = 0; i < elements.length - 1; i += 1) {
      const position = elements[i].compareDocumentPosition(elements[i + 1]);
      expect(
        Boolean(position & Node.DOCUMENT_POSITION_FOLLOWING),
        `Expected ${orderedSelectors[i]} to precede ${orderedSelectors[i + 1]}`,
      ).toBe(true);
    }

    for (const slug of ['prime-view', 'upside-square', 'horizon']) {
      const otherLaunch = LANCAMENTOS.find((item) => item.slug === slug)!;
      fixture.componentRef.setInput('item', otherLaunch);
      await fixture.whenStable();

      expect(root.querySelector('#demanda')).toBeNull();
      expect(root.querySelector('[data-testid="quem-procura-section"]')).toBeNull();
    }
  });

  it('renders valid definition list markup with dt before dd for Brumadinho 165 and launches without metric note', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    const definitionLists = Array.from(root.querySelectorAll('dl'));
    expect(definitionLists.length).toBeGreaterThanOrEqual(4);

    for (const dl of definitionLists) {
      const groups = Array.from(dl.children).filter((child) => child.tagName === 'DIV');
      expect(groups.length).toBeGreaterThan(0);

      for (const group of groups) {
        const childTags = Array.from(group.children).map((child) => child.tagName);
        expect(childTags.every((tag) => tag === 'DT' || tag === 'DD')).toBe(true);

        const firstDtIndex = childTags.indexOf('DT');
        const firstDdIndex = childTags.indexOf('DD');
        const lastDtIndex = childTags.lastIndexOf('DT');
        expect(firstDtIndex).toBe(0);
        expect(firstDdIndex).toBeGreaterThan(lastDtIndex);
      }
    }

    const heroNoteDd = Array.from(root.querySelectorAll('dl dd')).find((dd) =>
      dd.textContent?.includes(brumadinho.precoObservacao!),
    );
    expect(heroNoteDd).toBeDefined();

    const indicatorGroups = Array.from(root.querySelectorAll('#demanda dl > div'));
    expect(indicatorGroups.length).toBe(4);
    for (const stat of brumadinho.contextoBairro!.indicadores) {
      const matchingGroup = indicatorGroups.find(
        (group) =>
          group.querySelector('dt')?.textContent?.trim() === stat.rotulo &&
          group.querySelector('dd')?.textContent?.trim() === stat.valor,
      );
      expect(matchingGroup, `Expected indicator "${stat.rotulo}" (${stat.valor})`).toBeDefined();
      expect(matchingGroup?.className).toContain('flex-col-reverse');
    }

    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    for (const group of Array.from(root.querySelectorAll('dl > div'))) {
      const childTags = Array.from(group.children).map((child) => child.tagName);
      expect(childTags.every((tag) => tag === 'DT' || tag === 'DD')).toBe(true);
      expect(childTags.indexOf('DT')).toBe(0);
      expect(childTags.indexOf('DD')).toBeGreaterThan(childTags.lastIndexOf('DT'));
    }
  });
});
