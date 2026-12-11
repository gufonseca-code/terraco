import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import postcss, { type AtRule, type Rule } from 'postcss';
import { describe, expect, it, vi } from 'vitest';
import { type Lancamento, type LaunchFloorPlan, UtmService } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchFloorPlansComponent } from './launch-floor-plans.component';

function collectComponentCss(): string {
  return Array.from(document.head.querySelectorAll('style'))
    .map((styleEl) => styleEl.textContent ?? '')
    .join('\n');
}

const MOCK_PLANS: readonly LaunchFloorPlan[] = [
  {
    id: 'studio-32',
    categoria: 'Studio',
    titulo: 'Studio 32 m²',
    metragem: '32 m²',
    quartos: 'Studio',
    banhos: '1 banho',
    unidades: '12 unidades',
    precoAPartirDe: 380000,
    imagem: '/images/plantas/studio-32.webp',
    alt: 'Planta Studio 32 m²',
    width: 1200,
    height: 900,
  },
  {
    id: '2q-64',
    categoria: '2 quartos',
    titulo: '2 quartos com suíte',
    metragem: '64 m²',
    quartos: '2 quartos',
    banhos: '2 banhos',
    unidades: '24 unidades',
    precoAPartirDe: 690000,
    imagem: '/images/plantas/2q-64.webp',
    alt: 'Planta 2 quartos 64 m²',
    width: 1200,
    height: 900,
  },
];

const MOCK_LAUNCH: Lancamento = {
  slug: 'prime-view',
  nome: 'Prime View',
  tagline: 'Estoril',
  bairro: 'Estoril',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  endereco: 'Rua X, 100',
  visita: { decoradoDisponivel: true },
  badge: 'Lançamento',
  tags: [],
  quartos: '1 e 2 quartos',
  metragem: '32 a 64 m²',
  tipologias: 'Studio e 2 quartos',
  vagas: '1 vaga',
  resumo: 'Resumo',
  corCapa: 'moss',
  imagem: '/images/cover.webp',
  imagemWidth: 1024,
  imagemHeight: 614,
  imagemAlt: 'Prime View',
  diferenciais: [],
  whatsappMensagem: 'Oi!',
  published: true,
  plantas: [...MOCK_PLANS],
};

describe('LaunchFloorPlansComponent', () => {
  function setup(launch: Lancamento = MOCK_LAUNCH): ComponentFixture<LaunchFloorPlansComponent> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LaunchFloorPlansComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(LaunchFloorPlansComponent);
    fixture.componentRef.setInput('item', launch);
    return fixture;
  }

  it('renders nothing when launch has no floor plans', async () => {
    const fixture = setup({ ...MOCK_LAUNCH, plantas: [] });
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('#plantas')).toBeNull();
  });

  it('filters floor plans by category and resets active plan to first matching item', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    await fixture.whenStable();

    expect(component.categories()).toEqual([
      { name: 'Todas', count: 2 },
      { name: 'Studio', count: 1 },
      { name: '2 quartos', count: 1 },
    ]);
    expect(component.activePlan()?.id).toBe('studio-32');

    component.selectCategory('2 quartos');
    await fixture.whenStable();

    expect(component.filteredPlans()).toHaveLength(1);
    expect(component.activePlan()?.id).toBe('2q-64');

    const img = fixture.nativeElement.querySelector(
      '[data-testid="active-floor-plan-image"]',
    ) as HTMLImageElement | null;
    expect(img?.getAttribute('src')).toBe('/images/plantas/2q-64.webp');
    expect(img?.getAttribute('loading')).toBe('lazy');
  });

  it('renders no intent chip group or direct WhatsApp link and emits active plan when inquiring', async () => {
    const fixture = setup();
    const emitted: LaunchFloorPlan[] = [];
    fixture.componentInstance.inquirePlan.subscribe((plan) => emitted.push(plan));
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const directWaLinksOutsideDisclosure = Array.from(
      host.querySelectorAll('a[href^="https://wa.me"]'),
    ).filter(
      (el) =>
        !el.closest('[data-testid="floor-plan-visit-panel"][inert]') &&
        !el.matches('[data-testid="launch-book-request-action"]'),
    );
    expect(directWaLinksOutsideDisclosure).toHaveLength(0);
    expect(host.textContent).not.toContain('O que você precisa agora:');

    const inquireLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="floor-plan-inquire-action"]',
    );
    expect(inquireLink).not.toBeNull();
    expect(inquireLink?.getAttribute('href')).toBe('#contato-whatsapp');
    expect(inquireLink?.classList.contains('terraco-btn-moss')).toBe(true);
    expect(inquireLink?.classList.contains('bg-brand')).toBe(true);

    inquireLink!.click();
    await fixture.whenStable();
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.id).toBe('studio-32');

    fixture.componentInstance.selectPlan('2q-64');
    await fixture.whenStable();

    inquireLink!.click();
    await fixture.whenStable();
    expect(emitted).toHaveLength(2);
    expect(emitted[1]?.id).toBe('2q-64');
  });

  it('expands light-tone inline visit disclosure on Agendar visita with clean ARIA and preserves selection across close and reopen', async () => {
    const fixture = setup();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selectPlan('2q-64');
    await fixture.whenStable();

    const toggleBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="floor-plan-schedule-visit-toggle"]',
    );
    const panel = host.querySelector<HTMLElement>('[data-testid="floor-plan-visit-panel"]');
    expect(toggleBtn).not.toBeNull();
    expect(panel).not.toBeNull();

    // Clean disclosure button semantics and M3 outline button styling (not chip)
    expect(toggleBtn?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(toggleBtn?.classList.contains('terraco-m3-chip')).toBe(false);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn?.hasAttribute('aria-pressed')).toBe(false);
    expect(toggleBtn?.getAttribute('aria-controls')).toBe(panel?.id);
    expect(panel?.id).toBeTruthy();

    // Collapsed disclosure state with inert
    expect(panel?.classList.contains('terraco-m3-disclosure-panel')).toBe(true);
    expect(panel?.getAttribute('data-expanded')).toBe('false');
    expect(panel?.hasAttribute('inert')).toBe(true);

    toggleBtn!.click();
    await fixture.whenStable();

    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(toggleBtn?.classList.contains('bg-surface-container')).toBe(true);
    expect(panel?.getAttribute('data-expanded')).toBe('true');
    expect(panel?.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('[data-testid="floor-plan-visit-ics"]')).not.toBeNull();

    const dateButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-visit-date]'));
    const chosenDateIso = dateButtons[1]?.getAttribute('data-visit-date') ?? '';
    expect(chosenDateIso).not.toBe('');

    host.querySelector<HTMLButtonElement>('[data-visit-format="videochamada"]')?.click();
    dateButtons[1]?.click();
    host.querySelector<HTMLButtonElement>('[data-visit-window="tarde"]')?.click();
    await fixture.whenStable();

    const preview =
      host.querySelector('[data-testid="floor-plan-visit-preview"]')?.textContent ?? '';
    const waLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="floor-plan-visit-whatsapp"]',
    );
    const decodedHref = decodeURIComponent(waLink?.href ?? '');

    expect(preview).toContain('2 quartos com suíte');
    expect(preview).toContain('64 m²');
    expect(preview).toContain('Prime View (Estoril)');
    expect(preview).toContain('por videochamada');
    expect(preview).toContain('da tarde (14h–17h)');
    expect(decodedHref).toContain('2 quartos com suíte');
    expect(decodedHref).toContain('por videochamada');
    expect(decodedHref).toContain('da tarde (14h–17h)');

    // Close and reopen: active controls, WhatsApp URL, and ICS payload remain synchronized
    toggleBtn!.click();
    await fixture.whenStable();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(panel?.getAttribute('data-expanded')).toBe('false');
    expect(panel?.hasAttribute('inert')).toBe(true);

    toggleBtn!.click();
    await fixture.whenStable();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(panel?.getAttribute('data-expanded')).toBe('true');
    expect(panel?.hasAttribute('inert')).toBe(false);
    expect(
      host.querySelector('[data-visit-format="videochamada"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      host.querySelector(`[data-visit-date="${chosenDateIso}"]`)?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(host.querySelector('[data-visit-window="tarde"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );

    let capturedBlob: Blob | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation((obj: Blob | MediaSource) => {
        if (obj instanceof Blob) capturedBlob = obj;
        return 'blob:test-plan-ics';
      });
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      host.querySelector<HTMLButtonElement>('[data-testid="floor-plan-visit-ics"]')?.click();
      await fixture.whenStable();
      expect(capturedBlob).not.toBeNull();
      const icsText = await (capturedBlob as Blob | null)!.text();
      expect(icsText).toContain('Visita por videochamada');
      expect(icsText).toContain(chosenDateIso);
      expect(icsText).toContain('Tarde (14h–17h)');
      expect(icsText).not.toContain('Rua X');
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
    }

    // Clicking back to default format updates active button and preview immediately
    host.querySelector<HTMLButtonElement>('[data-visit-format="presencial"]')?.click();
    await fixture.whenStable();
    expect(
      host.querySelector('[data-visit-format="presencial"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(host.querySelector('[data-testid="floor-plan-visit-preview"]')?.textContent).toContain(
      'presencial no decorado',
    );
  });

  it('uses neutral in-person label in inline floor-plan scheduling when launch lacks a model unit', async () => {
    const preLaunch: Lancamento = {
      ...MOCK_LAUNCH,
      slug: 'brumadinho-165',
      nome: 'Brumadinho 165',
      bairro: 'Prado',
      endereco: 'Rua Brumadinho, 165, esquina com Rua Chapecó',
      badge: 'Pré-lançamento',
      visita: { decoradoDisponivel: false },
    };

    const fixture = setup(preLaunch);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    host
      .querySelector<HTMLButtonElement>('[data-testid="floor-plan-schedule-visit-toggle"]')
      ?.click();
    await fixture.whenStable();

    expect(host.querySelector('[data-visit-format="presencial"]')?.textContent?.trim()).toBe(
      'Atendimento presencial',
    );
    const preview =
      host.querySelector('[data-testid="floor-plan-visit-preview"]')?.textContent ?? '';
    expect(preview).toContain('Brumadinho 165 (Prado), presencial');
    expect(preview).not.toContain('no decorado');
  });

  it('opens and closes the lightbox at the active plan index and captures opener focus target', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    await fixture.whenStable();

    component.selectPlan('2q-64');
    await fixture.whenStable();

    const zoomBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Ampliar planta em tela cheia"]',
    ) as HTMLButtonElement;
    document.body.appendChild(fixture.nativeElement);
    try {
      zoomBtn.focus();
      zoomBtn.click();
      await fixture.whenStable();

      expect(component.lightboxOpen()).toBe(true);
      expect(component.lightboxIndex()).toBe(1);
      expect(component.lightboxOpener()).toBe(zoomBtn);

      component.closeLightbox();
      await fixture.whenStable();
      expect(component.lightboxOpen()).toBe(false);
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('opens the lightbox when clicking directly on the floor plan image without nested buttons', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    await fixture.whenStable();

    const image = fixture.nativeElement.querySelector(
      '[data-testid="active-floor-plan-image"]',
    ) as HTMLImageElement | null;
    expect(image).not.toBeNull();

    const enclosingButton = image?.closest('button');
    expect(enclosingButton).not.toBeNull();
    expect(enclosingButton?.querySelectorAll('button')).toHaveLength(0);
    expect(enclosingButton?.textContent).toContain('Ampliar planta');

    image?.click();
    await fixture.whenStable();

    expect(component.lightboxOpen()).toBe(true);
    expect(component.lightboxIndex()).toBe(0);
  });

  it('renders floor plan items and guards .m3e-plan-item:active under prefers-reduced-motion', async () => {
    const launchWithPlans = LANCAMENTOS.find((item) => (item.plantas?.length ?? 0) > 0);
    if (!launchWithPlans) {
      throw new Error('Expected at least one launch fixture with floor plans');
    }

    const fixture = setup(launchWithPlans);
    await fixture.whenStable();

    const planItems = fixture.nativeElement.querySelectorAll('.m3e-plan-item');
    expect(planItems.length).toBeGreaterThan(0);

    const selectedItem = planItems[0] as HTMLElement;
    expect(selectedItem.classList.contains('bg-elevated')).toBe(true);
    expect(selectedItem.classList.contains('border-border-control')).toBe(true);
    if (planItems.length > 1) {
      const unselectedItem = planItems[1] as HTMLElement;
      expect(unselectedItem.classList.contains('bg-transparent')).toBe(true);
      expect(unselectedItem.classList.contains('border-transparent')).toBe(true);
    }

    const root = postcss.parse(collectComponentCss());

    let restingBorderRadius: string | undefined;
    let selectedBorderRadius: string | undefined;
    let activeBorderRadius: string | undefined;
    let activeScaleTransform: string | undefined;
    let reducedMotionActiveTransition: string | undefined;
    let reducedMotionActiveTransform: string | undefined;
    let reducedMotionActiveBorderRadius: string | undefined;

    root.walkRules((rule: Rule) => {
      const parent = rule.parent;
      const inReducedMotion =
        parent?.type === 'atrule' &&
        (parent as AtRule).name === 'media' &&
        (parent as AtRule).params.includes('prefers-reduced-motion: reduce');

      const selectors = rule.selectors;
      const matchesResting = selectors.some((sel) =>
        /^\.m3e-plan-item(?:\[_ngcontent-[^\]]+\])?$/.test(sel),
      );
      const matchesSelected = selectors.some((sel) =>
        /\.m3e-plan-item(?:\[_ngcontent-[^\]]+\])?\[aria-selected=['"]?true['"]?\](?:\[_ngcontent-[^\]]+\])?$/.test(
          sel,
        ),
      );
      const matchesActive = selectors.some((sel) =>
        /\.m3e-plan-item(?:\[[^\]]+\])?:active$/.test(sel),
      );

      if (matchesResting && !inReducedMotion) {
        rule.walkDecls('border-radius', (decl) => {
          restingBorderRadius = decl.value;
        });
      }

      if (matchesSelected && !inReducedMotion) {
        rule.walkDecls('border-radius', (decl) => {
          selectedBorderRadius = decl.value;
        });
      }

      if (!matchesActive) {
        return;
      }

      rule.walkDecls((decl) => {
        if (inReducedMotion) {
          if (decl.prop === 'transition') reducedMotionActiveTransition = decl.value;
          if (decl.prop === 'transform') reducedMotionActiveTransform = decl.value;
          if (decl.prop === 'border-radius') reducedMotionActiveBorderRadius = decl.value;
        } else {
          if (decl.prop === 'border-radius') activeBorderRadius = decl.value;
          if (decl.prop === 'transform') activeScaleTransform = decl.value;
        }
      });
    });

    const mobileSelector = fixture.nativeElement.querySelector(
      '[role="group"][aria-label="Selecionar planta"]',
    ) as HTMLElement | null;
    expect(mobileSelector?.classList.contains('terraco-scroll-strip')).toBe(true);

    expect(restingBorderRadius).toBe('var(--radius-morph-pill)');
    expect(selectedBorderRadius).toBe('var(--radius-morph-active)');
    expect(activeBorderRadius).toBe('var(--radius-m3-md)');
    expect(activeScaleTransform).toBe('scale(0.985)');
    expect(reducedMotionActiveTransition).toBe('none');
    expect(reducedMotionActiveTransform).toBe('none');
    expect(reducedMotionActiveBorderRadius).toBeUndefined();
  });

  it('renders a labeled WebP download anchor with dimensions, slugified filename, and same-origin direct download', async () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    await fixture.whenStable();

    const downloadLink = fixture.nativeElement.querySelector(
      '[data-testid="floor-plan-download-action"]',
    ) as HTMLAnchorElement | null;
    expect(downloadLink).not.toBeNull();
    expect(downloadLink?.closest('button')).toBeNull();
    expect(downloadLink?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(downloadLink?.classList.contains('absolute')).toBe(false);
    expect(downloadLink?.getAttribute('href')).toBe('/images/plantas/studio-32.webp');
    expect(downloadLink?.getAttribute('download')).toBe('prime-view-studio-32-m2.webp');
    expect(downloadLink?.getAttribute('target')).toBeNull();
    expect(downloadLink?.getAttribute('rel')).toBeNull();
    expect(downloadLink?.textContent).toContain('Baixar imagem (WebP)');
    expect(downloadLink?.textContent).toContain('1200×900 px');

    component.selectPlan('2q-64');
    await fixture.whenStable();

    expect(downloadLink?.getAttribute('href')).toBe('/images/plantas/2q-64.webp');
    expect(downloadLink?.getAttribute('download')).toBe('prime-view-2-quartos-com-suite.webp');
    expect(component.lightboxOpen()).toBe(false);
  });

  it('always renders Materiais e documentos with printable sheet action and WhatsApp book request when bookUrl is empty', async () => {
    const fixture = setup({ ...MOCK_LAUNCH, bookUrl: undefined, plantasUrls: [] });
    await fixture.whenStable();

    const docsBlock = fixture.nativeElement.querySelector(
      '[data-testid="floor-plan-documents"]',
    ) as HTMLElement | null;
    expect(docsBlock).not.toBeNull();
    expect(docsBlock?.textContent).toContain('Materiais e documentos');

    const printBtn = docsBlock?.querySelector<HTMLButtonElement>(
      '[data-testid="floor-plan-print-sheet-action"]',
    );
    expect(printBtn?.textContent).toContain('Gerar ficha técnica (PDF)');

    const bookRequestLink = docsBlock?.querySelector<HTMLAnchorElement>(
      '[data-testid="launch-book-request-action"]',
    );
    expect(bookRequestLink).not.toBeNull();
    expect(bookRequestLink?.textContent).toContain('Solicitar book oficial');
    expect(decodeURIComponent(bookRequestLink?.href ?? '')).toContain('Prime View');

    const statusNote = docsBlock?.querySelector<HTMLElement>(
      '[data-testid="floor-plan-documents-status"]',
    );
    expect(statusNote?.textContent).toContain('Book da incorporadora em preparação');
  });

  it('renders bookUrl and plantasUrls download links with PDF badges when populated', async () => {
    const fixture = setup({
      ...MOCK_LAUNCH,
      bookUrl: 'https://storage.googleapis.com/terraco/prime-view/book-digital.pdf?alt=media',
      plantasUrls: [
        {
          titulo: 'Caderno de plantas (PDF)',
          url: 'https://storage.googleapis.com/terraco/prime-view/caderno-plantas.pdf',
        },
        {
          titulo: 'Memorial descritivo',
          url: 'https://storage.googleapis.com/terraco/prime-view/memorial.pdf',
        },
      ],
    });
    await fixture.whenStable();

    const docsBlock = fixture.nativeElement.querySelector(
      '[data-testid="floor-plan-documents"]',
    ) as HTMLElement | null;
    expect(docsBlock).not.toBeNull();
    expect(docsBlock?.querySelector('[data-testid="launch-book-request-action"]')).toBeNull();

    const bookLink = docsBlock?.querySelector(
      '[data-testid="launch-book-download"]',
    ) as HTMLAnchorElement | null;
    expect(bookLink).not.toBeNull();
    expect(bookLink?.textContent).toContain('Baixar book do empreendimento');
    expect(bookLink?.textContent).toContain('PDF');
    expect(bookLink?.getAttribute('href')).toBe(
      'https://storage.googleapis.com/terraco/prime-view/book-digital.pdf?alt=media',
    );
    expect(bookLink?.getAttribute('download')).toBe('prime-view-book.pdf');
    expect(bookLink?.getAttribute('target')).toBe('_blank');
    expect(bookLink?.getAttribute('rel')).toBe('noopener noreferrer');

    const planDocLinks = Array.from(
      docsBlock?.querySelectorAll('[data-testid="launch-plan-doc-download"]') ?? [],
    ) as HTMLAnchorElement[];
    expect(planDocLinks).toHaveLength(2);

    expect(planDocLinks[0]?.textContent).toContain('Caderno de plantas (PDF)');
    expect(planDocLinks[0]?.textContent).toContain('PDF');
    expect(planDocLinks[0]?.getAttribute('href')).toBe(
      'https://storage.googleapis.com/terraco/prime-view/caderno-plantas.pdf',
    );
    expect(planDocLinks[0]?.getAttribute('download')).toBe('prime-view-caderno-de-plantas-pdf.pdf');
    expect(planDocLinks[0]?.getAttribute('target')).toBe('_blank');
    expect(planDocLinks[0]?.getAttribute('rel')).toBe('noopener noreferrer');

    expect(planDocLinks[1]?.textContent).toContain('Memorial descritivo');
    expect(planDocLinks[1]?.textContent).toContain('PDF');
    expect(planDocLinks[1]?.getAttribute('href')).toBe(
      'https://storage.googleapis.com/terraco/prime-view/memorial.pdf',
    );
    expect(planDocLinks[1]?.getAttribute('download')).toBe('prime-view-memorial-descritivo.pdf');
  });

  it('shows launch price range and Simular esta faixa link when a plan lacks a fixed precoAPartirDe', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    const fixture = setup(primeView);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Valor sob consulta');
    expect(host.textContent).toContain('Faixa R$');

    const rangeBox = host.querySelector('[data-testid="floor-plan-price-range"]');
    expect(rangeBox).not.toBeNull();
    expect(rangeBox?.textContent).toContain('484.676');
    expect(rangeBox?.textContent).toContain('1.114.288');

    const simLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="floor-plan-simulate-range"]',
    );
    expect(simLink).not.toBeNull();
    expect(simLink?.getAttribute('href')).toBe('#condicoes');
    expect(simLink?.textContent).toContain('Simular esta faixa');
  });

  it('opens the client-side printable technical sheet with plan specs, price, and registration data', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    const fixture = setup(primeView);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const dialog = host.querySelector<HTMLDialogElement>(
      '[data-testid="floor-plan-print-sheet-dialog"]',
    );
    expect(dialog).not.toBeNull();
    dialog!.showModal = vi.fn(() => dialog!.setAttribute('open', ''));
    dialog!.close = vi.fn(() => dialog!.removeAttribute('open'));

    const printActionBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="floor-plan-print-sheet-action"]',
    );
    printActionBtn!.click();
    await fixture.whenStable();

    expect(dialog!.showModal).toHaveBeenCalledTimes(1);
    const sheetContent = host.querySelector<HTMLElement>(
      '[data-testid="floor-plan-print-sheet-content"]',
    );
    expect(sheetContent).not.toBeNull();
    expect(sheetContent?.textContent).toContain('Prime View');
    expect(sheetContent?.textContent).toContain('Tipo 49,38 m²');
    expect(sheetContent?.textContent).toContain('abril/2028');
    expect(sheetContent?.textContent).toContain('167.015');

    const sheetImg = host.querySelector<HTMLImageElement>(
      '[data-testid="floor-plan-print-sheet-image"]',
    );
    expect(sheetImg?.getAttribute('src')).toBe(
      '/images/lancamentos/prime-view/planta-tipo-49m2.webp',
    );

    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    try {
      host
        .querySelector<HTMLButtonElement>('[data-testid="floor-plan-print-sheet-print-btn"]')
        ?.click();
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      printSpy.mockRestore();
    }

    host
      .querySelector<HTMLButtonElement>('[data-testid="floor-plan-print-sheet-close-btn"]')
      ?.click();
    await fixture.whenStable();
    expect(dialog!.close).toHaveBeenCalledTimes(1);
  });

  it('never renders Valor sob consulta across any published launch with hero pricing', async () => {
    for (const launch of LANCAMENTOS) {
      if (launch.published === false || !launch.precoAPartirDe || !launch.plantas?.length) continue;
      const fixture = setup(launch);
      await fixture.whenStable();
      expect(
        fixture.nativeElement.textContent,
        `${launch.slug} should not show Valor sob consulta`,
      ).not.toContain('Valor sob consulta');
      expect(
        fixture.nativeElement.querySelector('[data-testid="floor-plan-documents"]'),
        `${launch.slug} must render Materiais e documentos`,
      ).not.toBeNull();
    }
  });

  it('renders semantic hidden markup for all inactive floor plans including specs, payment examples, and lazy images', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
    expect(primeView).toBeDefined();
    expect(primeView?.plantas?.length).toBe(7);

    const fixture = setup(primeView!);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const inactiveArticles = Array.from(
      host.querySelectorAll<HTMLElement>('[data-testid="inactive-floor-plan"]'),
    );
    expect(inactiveArticles).toHaveLength(6);

    for (const article of inactiveArticles) {
      expect(article.hasAttribute('hidden')).toBe(true);
      const img = article.querySelector('img');
      expect(img?.getAttribute('loading')).toBe('lazy');
      expect(img?.getAttribute('decoding')).toBe('async');
      expect(img?.getAttribute('src')).toBeTruthy();
      expect(img?.getAttribute('alt')).toBeTruthy();
    }

    const fullText = host.textContent ?? '';
    for (const plan of primeView!.plantas!) {
      expect(fullText).toContain(plan.titulo);
      expect(fullText).toContain(plan.metragem);
      if (plan.parcelaExemplo) {
        expect(fullText).toContain(plan.parcelaExemplo);
      }
    }
  });
});
