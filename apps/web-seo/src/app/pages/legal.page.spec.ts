import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CONSENT_STORAGE_KEY, ConsentService } from '../core/consent.service';
import { LegalPageComponent } from './legal.page';

describe('LegalPageComponent', () => {
  let fixture: ComponentFixture<LegalPageComponent>;
  let consentService: ConsentService;

  beforeEach(async () => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [LegalPageComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    consentService = TestBed.inject(ConsentService);
    fixture = TestBed.createComponent(LegalPageComponent);
    fixture.componentRef.setInput('kind', 'privacidade');
    await fixture.whenStable();
  });

  afterEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  });

  it('displays current cookie status and a 44px Gerenciar cookies button in Section 5 on /privacidade', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const manageButton = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Gerenciar cookies',
    );

    expect(manageButton).toBeDefined();
    expect(manageButton?.className).toContain('min-h-[44px]');
    expect(host.textContent).toContain('Escolha ainda não definida');

    consentService.accept();
    await fixture.whenStable();
    expect(host.textContent).toContain('Cookies de medição ativos');

    consentService.decline();
    await fixture.whenStable();
    expect(host.textContent).toContain('Apenas cookies essenciais');

    expect(consentService.bannerOpen()).toBe(false);
    manageButton?.click();
    await fixture.whenStable();
    expect(consentService.bannerOpen()).toBe(true);
  });

  it('does not render the inline cookie control on /termos', async () => {
    fixture.componentRef.setInput('kind', 'termos');
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const manageButton = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Gerenciar cookies',
    );
    expect(manageButton).toBeUndefined();
  });
});
