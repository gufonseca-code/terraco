import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LANCAMENTOS } from '../../core';
import {
  LaunchFloorPlansComponent,
  shouldDisplayPlanAreaBadge,
} from './launch-floor-plans.component';

describe('LaunchFloorPlansComponent', () => {
  let fixture: ComponentFixture<LaunchFloorPlansComponent>;
  let component: LaunchFloorPlansComponent;
  const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;

  beforeEach(() => {
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        if (!this.hasAttribute('open')) return;
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      };
    }

    TestBed.configureTestingModule({
      imports: [LaunchFloorPlansComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LaunchFloorPlansComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('item', primeView);
  });

  it('renders floor plan stage with minimum height and opens lightbox when clicking the inline image', async () => {
    await fixture.whenStable();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="floor-plan-stage"]',
    ) as HTMLElement;
    expect(stage.className).toContain('min-h-[300px]');
    expect(stage.className).toContain('sm:min-h-[380px]');

    const img = fixture.nativeElement.querySelector(
      '[data-testid="active-floor-plan-image"]',
    ) as HTMLImageElement;
    expect(component.lightboxOpen()).toBe(false);

    img.click();
    await fixture.whenStable();

    expect(component.lightboxOpen()).toBe(true);
    expect(component.lightboxIndex()).toBe(0);
  });

  it('syncs selectedPlanId when lightbox index changes', async () => {
    await fixture.whenStable();
    expect(component.activePlan()?.id).toBe('prime-view-tipo-49');

    component.openActivePlanLightbox();
    component.onLightboxIndexChange(1);
    component.closeLightbox();
    await fixture.whenStable();

    expect(component.selectedPlanId()).toBe('prime-view-tipo-51');
    expect(component.activePlan()?.titulo).toBe('Tipo 51,67 m²');
    expect(component.lightboxOpen()).toBe(false);
  });

  it('selects a floor plan when clicking a desktop listbox option', async () => {
    await fixture.whenStable();
    expect(component.activePlan()?.id).toBe('prime-view-tipo-49');

    const options = fixture.nativeElement.querySelectorAll(
      '[role="option"]',
    ) as NodeListOf<HTMLElement>;
    expect(options.length).toBeGreaterThan(1);

    options[1].dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    options[1].click();
    await fixture.whenStable();

    expect(component.selectedPlanId()).toBe('prime-view-tipo-51');
    expect(component.activePlan()?.id).toBe('prime-view-tipo-51');
  });

  it('uses .terraco-m3-select-card in a single-column vertical listbox with active border, checkmark, and polite live announcements', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const listbox = root.querySelector('[role="listbox"]') as HTMLElement | null;
    expect(listbox).not.toBeNull();
    expect(listbox?.getAttribute('aria-orientation')).toBe('vertical');
    expect(listbox?.className).toContain('md:flex-col');
    expect(listbox?.className).not.toContain('md:grid-cols-2');

    const options = Array.from(root.querySelectorAll('[role="option"]')) as HTMLElement[];
    expect(options.length).toBeGreaterThan(1);
    for (const option of options) {
      expect(option.classList.contains('terraco-m3-select-card')).toBe(true);
      expect(option.classList.contains('m3e-plan-item')).toBe(false);
    }

    expect(options[0].className).toContain('border-ink');
    expect(options[0].querySelector('[data-testid="floor-plan-selected-check"]')).not.toBeNull();
    expect(options[1].querySelector('[data-testid="floor-plan-selected-check"]')).toBeNull();

    const liveRegion = root.querySelector(
      '[data-testid="active-floor-plan-status"]',
    ) as HTMLElement | null;
    expect(liveRegion).not.toBeNull();
    expect(liveRegion?.getAttribute('aria-live')).toBe('polite');
    expect(liveRegion?.classList.contains('sr-only')).toBe(true);
    expect(liveRegion?.textContent).toContain('Tipo 49,38 m²');
    expect(liveRegion?.textContent).toContain('49,38 m²');

    component.selectPlan('prime-view-tipo-51');
    await fixture.whenStable();

    expect(options[0].querySelector('[data-testid="floor-plan-selected-check"]')).toBeNull();
    expect(options[1].className).toContain('border-ink');
    expect(options[1].querySelector('[data-testid="floor-plan-selected-check"]')).not.toBeNull();
    expect(liveRegion?.textContent).toContain('Tipo 51,67 m²');
    expect(liveRegion?.textContent).toContain('51,67 m²');
  });

  it('renders a quiet inline expiration caption, muted Ref. anterior card prices, and tagged WhatsApp URLs for Upside Square', async () => {
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upsideSquare);
    await fixture.whenStable();

    const notices = fixture.nativeElement.querySelectorAll(
      '[data-testid="floor-plans-expired-table-notice"]',
    );
    expect(notices.length).toBe(1);

    const notice = notices[0] as HTMLElement;
    expect(notice.getAttribute('role')).toBeNull();
    expect(notice.className).not.toContain('bg-warning-surface');
    expect(fixture.nativeElement.querySelectorAll('[role="status"]').length).toBe(0);
    expect(notice.textContent).toContain('Tabela nº 03/2026');
    expect(notice.textContent).toContain('30/11/2026');
    expect(notice.textContent).toContain('Valores exibidos como referência anterior');

    const whatsappLink = fixture.nativeElement.querySelector(
      '[data-testid="floor-plans-expired-table-whatsapp"]',
    ) as HTMLAnchorElement | null;
    expect(whatsappLink?.href).toContain('wa.me/');
    expect(new URL(whatsappLink!.href).searchParams.get('text')).toContain('30/11/2026');

    const cardPrices = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="floor-plan-card-price"]'),
    ) as HTMLElement[];
    expect(cardPrices.length).toBeGreaterThan(0);
    for (const cardPrice of cardPrices) {
      expect(cardPrice.textContent?.trim()).toMatch(/^Ref\. anterior:\s*R\$/);
      expect(cardPrice.className).toContain('text-ink-muted');
    }

    const priceLabel = fixture.nativeElement.querySelector(
      '[data-testid="active-floor-plan-price-label"]',
    ) as HTMLElement | null;
    expect(priceLabel?.textContent?.trim()).toBe('A partir de (ref. anterior)');

    const tabelaText = new URL(component.activePlanWhatsappHref()).searchParams.get('text') ?? '';
    expect(tabelaText).toContain('ref. anterior');
    expect(tabelaText).toContain('Tabela nº 03/2026');
    expect(tabelaText).toContain('30/11/2026');
    expect(tabelaText).toContain('tabela vigente atualizada');

    component.selectIntent('condicoes_entrada');
    await fixture.whenStable();

    const condicoesText =
      new URL(component.activePlanWhatsappHref()).searchParams.get('text') ?? '';
    expect(condicoesText).toContain('ref. anterior');
    expect(condicoesText).toContain('Tabela nº 03/2026');
    expect(condicoesText).toContain('30/11/2026');
    expect(condicoesText).toContain('tabela vigente atualizada');
  });

  it('does not render expiration notice or prior-reference labels when table is valid', async () => {
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('[data-testid="floor-plans-expired-table-notice"]'),
    ).toBeNull();

    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', {
      ...upsideSquare,
      fluxoDireto: {
        ...upsideSquare.fluxoDireto!,
        tabelaValidaAte: '2099-12-31',
      },
    });
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('[data-testid="floor-plans-expired-table-notice"]'),
    ).toBeNull();

    const cardPrices = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="floor-plan-card-price"]'),
    ) as HTMLElement[];
    expect(cardPrices.length).toBeGreaterThan(0);
    for (const cardPrice of cardPrices) {
      expect(cardPrice.textContent?.trim()).toMatch(/^A partir de\s+R\$/);
      expect(cardPrice.className).toContain('text-ink');
    }

    const priceLabel = fixture.nativeElement.querySelector(
      '[data-testid="active-floor-plan-price-label"]',
    ) as HTMLElement | null;
    expect(priceLabel?.textContent?.trim()).toBe('A partir de');

    const tabelaText = new URL(component.activePlanWhatsappHref()).searchParams.get('text') ?? '';
    expect(tabelaText).not.toContain('ref. anterior');
    expect(tabelaText).toContain('a partir de');
  });

  it('keeps the stage trigger button mounted across plan switches inside the lightbox and restores focus on close', async () => {
    await fixture.whenStable();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="floor-plan-stage"]',
    ) as HTMLElement;
    const triggerButton = stage.querySelector('button') as HTMLButtonElement;
    expect(triggerButton).not.toBeNull();

    triggerButton.focus();
    expect(document.activeElement).toBe(triggerButton);

    triggerButton.click();
    await fixture.whenStable();

    expect(component.lightboxOpen()).toBe(true);

    const nextButton = fixture.nativeElement.querySelector(
      'app-image-lightbox button[aria-label="Próxima imagem"]',
    ) as HTMLButtonElement | null;
    expect(nextButton).not.toBeNull();
    nextButton?.click();
    await fixture.whenStable();

    expect(component.selectedPlanId()).toBe('prime-view-tipo-51');
    const stageButtonAfterSwitch = stage.querySelector('button') as HTMLButtonElement;
    expect(stageButtonAfterSwitch).toBe(triggerButton);
    expect(triggerButton.isConnected).toBe(true);
    expect(triggerButton.getAttribute('aria-label')).toBe('Ampliar Tipo 51,67 m² em tela cheia');

    const closeButton = fixture.nativeElement.querySelector(
      'app-image-lightbox button[aria-label="Fechar galeria"]',
    ) as HTMLButtonElement | null;
    expect(closeButton).not.toBeNull();
    closeButton?.click();
    await fixture.whenStable();

    expect(component.lightboxOpen()).toBe(false);
    expect(document.activeElement).toBe(triggerButton);
  });

  it('renders a single unified responsive listbox without a separate mobile chip cluster', async () => {
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[aria-label="Selecionar planta"]')).toBeNull();

    const listbox = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement | null;
    expect(listbox).not.toBeNull();
    expect(listbox!.className).not.toContain('hidden');
    expect(listbox!.className).toContain('block');
    expect(listbox!.className).toContain('space-y-1.5');
    expect(listbox!.className).toContain('md:flex-col');
    expect(listbox!.className).not.toContain('md:grid-cols-2');
    expect(listbox!.className).toContain('lg:col-span-5');
    expect(listbox!.className).toContain('max-h-[320px]');
    expect(listbox!.className).toContain('overflow-y-auto');

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLElement>,
    );
    expect(options.length).toBe(primeView.plantas!.length);
    for (const option of options) {
      expect(option.className).toContain('min-h-[44px]');
      expect(option.classList.contains('shrink-0')).toBe(true);
    }

    const tabbableOptions = options.filter((el) => el.getAttribute('tabindex') === '0');
    expect(tabbableOptions.length).toBe(1);
    expect(tabbableOptions[0]).toBe(options[0]);

    component.selectPlan(primeView.plantas![1].id);
    await fixture.whenStable();
    expect(options[1].className).toContain('border-ink');
    expect(options[0].className).not.toContain('border-ink');
    for (const option of options) {
      expect(option.classList.contains('shrink-0')).toBe(true);
    }
  });

  it('deduplicates area badges when plan.titulo already contains plan.metragem on Prime View and Horizon', async () => {
    expect(shouldDisplayPlanAreaBadge({ titulo: 'Tipo 49,38 m²', metragem: '49,38 m²' })).toBe(
      false,
    );
    expect(
      shouldDisplayPlanAreaBadge({ titulo: 'Studio 30 m²', metragem: '30,10 a 35,33 m²' }),
    ).toBe(true);
    expect(shouldDisplayPlanAreaBadge({ titulo: 'Studio Garden 40 m²', metragem: '40 m²' })).toBe(
      false,
    );
    expect(shouldDisplayPlanAreaBadge({ titulo: 'Layout 01', metragem: '28,11 a 43,20 m²' })).toBe(
      true,
    );
    expect(shouldDisplayPlanAreaBadge({ titulo: 'Tipo', metragem: '   ' })).toBe(false);

    for (const slug of ['prime-view', 'horizon'] as const) {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const areaBadges = fixture.nativeElement.querySelectorAll('[data-testid="plan-option-area"]');
      expect(areaBadges.length).toBe(0);
    }
  });

  it('renders price, rooms, bathrooms, and unit availability in Upside Square listbox cards and bounds mobile height only when > 5 plans appear', async () => {
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upsideSquare);
    await fixture.whenStable();

    const listbox = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement;
    expect(listbox.className).toContain('max-h-[320px]');
    expect(listbox.className).toContain('overflow-y-auto');

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLElement>,
    );
    expect(options.length).toBe(13);

    // Priced option (Upside Square table is expired, so card price uses Ref. anterior)
    expect(options[0].textContent).toContain('Studio 30 m²');
    expect(options[0].textContent).toContain('Studio · 1 banho');
    expect(options[0].textContent).toContain('30,10 a 35,33 m²');
    expect(options[0].textContent).toContain('Ref. anterior: R$');
    expect(options[0].textContent).toContain('Studio 502');

    // Unpriced option with units (Studio Garden 40 m²)
    const garden40Option = options.find((el) => el.textContent?.includes('Studio Garden 40 m²'))!;
    expect(garden40Option.textContent).toContain('Studio · 1 banho');
    expect(garden40Option.textContent).toContain('Valor sob consulta');
    expect(garden40Option.textContent).toContain('Apt 410');
    expect(garden40Option.querySelector('[data-testid="plan-option-area"]')).toBeNull();
    expect(garden40Option.querySelector('[data-testid="plan-option-highlight"]')).toBeNull();

    // Filtering to a category with <= 5 plans removes the mobile height bound and syncs roving focus
    const studioChip = Array.from(
      fixture.nativeElement.querySelectorAll(
        '[aria-label="Filtrar plantas por tipologia"] button',
      ) as NodeListOf<HTMLButtonElement>,
    ).find((btn) => btn.textContent?.includes('Studio'))!;

    // Select a non-first option before changing category
    options[2].dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    options[2].click();
    await fixture.whenStable();
    expect(component.activePlan()?.id).toBe('upside-studio-33');

    studioChip.click();
    await fixture.whenStable();

    expect(component.selectedCategory()).toBe('Studio');
    expect(component.activePlan()?.id).toBe('upside-studio-30');

    const filteredListbox = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement;
    expect(filteredListbox.className).not.toContain('max-h-[320px]');

    const filteredOptions = Array.from(
      fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLElement>,
    );
    expect(filteredOptions.length).toBe(3);
    const tabbableAfterFilter = filteredOptions.filter((el) => el.getAttribute('tabindex') === '0');
    expect(tabbableAfterFilter.length).toBe(1);
    expect(tabbableAfterFilter[0]).toBe(filteredOptions[0]);
  });

  it('displays single-line destaque summaries on Brumadinho 165 cards and does not bound mobile height for 5 plans', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const listbox = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement;
    expect(listbox.className).not.toContain('max-h-[320px]');

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLElement>,
    );
    expect(options.length).toBe(5);

    options.forEach((option, index) => {
      const plan = brumadinho.plantas![index];
      const highlight = option.querySelector(
        '[data-testid="plan-option-highlight"]',
      ) as HTMLElement | null;
      expect(highlight).not.toBeNull();
      expect(highlight!.className).toContain('line-clamp-1');
      expect(highlight!.textContent?.trim()).toBe(plan.destaque);
      expect(option.textContent).toContain('Valor sob consulta');
    });
  });

  it('updates floor-plan-whatsapp-preview on plan and intent changes with exact wa.me text parity and WhatsApp-explicit CTAs', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    // Simular entrada chip is removed and replaced by Condições e entrada
    expect(root.textContent).not.toContain('Simular entrada');
    expect(root.textContent).toContain('Condições e entrada');

    // Every intent CTA explicitly names WhatsApp
    for (const option of component.intentOptions) {
      expect(option.ctaLabel).toContain('no WhatsApp');
    }

    const plansToCheck = component.plans().slice(0, 2);
    expect(plansToCheck.length).toBe(2);

    for (const plan of plansToCheck) {
      component.selectPlan(plan.id);

      for (const option of component.intentOptions) {
        component.selectIntent(option.key);
        await fixture.whenStable();

        const preview = root.querySelector(
          '[data-testid="floor-plan-whatsapp-preview"]',
        ) as HTMLElement | null;
        const handoff = preview?.closest('app-whatsapp-handoff') as HTMLElement | null;
        const cta = handoff?.querySelector('a') as HTMLAnchorElement | null;

        expect(preview).not.toBeNull();
        expect(cta).not.toBeNull();
        expect(cta!.textContent?.trim()).toBe(option.ctaLabel);
        expect(cta!.textContent?.trim()).toContain('no WhatsApp');

        const decodedText = new URL(cta!.href).searchParams.get('text');
        expect(decodedText).toBe(component.activePlanWhatsappMessage());
        expect(decodedText).toContain(plan.titulo);
        expect(preview!.textContent?.trim()).toBe(`“${decodedText}”`);
      }
    }
  });
});
