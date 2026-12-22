import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LANCAMENTOS } from '../../core';
import { LaunchFloorPlansComponent } from './launch-floor-plans.component';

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

  it('renders one section-level expiration banner and prior-reference active price label for Upside Square', async () => {
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upsideSquare);
    await fixture.whenStable();

    const banners = fixture.nativeElement.querySelectorAll(
      '[data-testid="floor-plans-expired-table-banner"]',
    );
    expect(banners.length).toBe(1);

    const banner = banners[0] as HTMLElement;
    expect(banner.getAttribute('role')).toBe('status');
    expect(banner.textContent).toContain('Tabela nº 03/2026');
    expect(banner.textContent).toContain('30/11/2026');

    const whatsappLink = fixture.nativeElement.querySelector(
      '[data-testid="floor-plans-expired-table-whatsapp"]',
    ) as HTMLAnchorElement | null;
    expect(whatsappLink?.href).toContain('wa.me/');
    expect(new URL(whatsappLink!.href).searchParams.get('text')).toContain('30/11/2026');

    const priceLabel = fixture.nativeElement.querySelector(
      '[data-testid="active-floor-plan-price-label"]',
    ) as HTMLElement | null;
    expect(priceLabel?.textContent?.trim()).toBe('A partir de (ref. anterior)');
  });

  it('does not render expiration banner or prior-reference label when table is valid', async () => {
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('[data-testid="floor-plans-expired-table-banner"]'),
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
      fixture.nativeElement.querySelector('[data-testid="floor-plans-expired-table-banner"]'),
    ).toBeNull();

    const priceLabel = fixture.nativeElement.querySelector(
      '[data-testid="active-floor-plan-price-label"]',
    ) as HTMLElement | null;
    expect(priceLabel?.textContent?.trim()).toBe('A partir de');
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
