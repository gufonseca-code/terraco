import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EditorialLinkComponent } from './editorial-link.component';

describe('EditorialLinkComponent', () => {
  let fixture: ComponentFixture<EditorialLinkComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EditorialLinkComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(EditorialLinkComponent);
  });

  it('renders visible label, sr-only destination context with space, and aria-hidden SVG', async () => {
    fixture.componentRef.setInput('routerLink', ['/lancamentos', 'prime-view']);
    fixture.componentRef.setInput('label', 'Conhecer lançamento');
    fixture.componentRef.setInput('contextSuffix', 'Prime View');
    await fixture.whenStable();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(anchor).not.toBeNull();
    expect(anchor.getAttribute('href')).toBe('/lancamentos/prime-view');
    expect(anchor.classList.contains('terraco-link-editorial')).toBe(true);
    expect(anchor.classList.contains('relative')).toBe(true);
    expect(anchor.textContent?.trim()).toBe('Conhecer lançamento Prime View');

    const visibleSpan = anchor.querySelector('span:not(.sr-only)') as HTMLSpanElement;
    const srOnlySpan = anchor.querySelector('span.sr-only') as HTMLSpanElement;
    const svg = anchor.querySelector('svg') as SVGElement;

    expect(visibleSpan.textContent).toBe('Conhecer lançamento');
    expect(srOnlySpan.textContent).toBe(' Prime View');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.classList.contains('terraco-link-arrow')).toBe(true);
  });

  it('supports queryParams, ink tone, md size, normal weight, and groupHoverArrow', async () => {
    fixture.componentRef.setInput('routerLink', ['/lancamentos']);
    fixture.componentRef.setInput('queryParams', { q: 'Estoril' });
    fixture.componentRef.setInput('label', 'Ver lançamentos');
    fixture.componentRef.setInput('contextSuffix', 'em Estoril');
    fixture.componentRef.setInput('tone', 'ink');
    fixture.componentRef.setInput('size', 'md');
    fixture.componentRef.setInput('weight', 'normal');
    fixture.componentRef.setInput('groupHoverArrow', true);
    await fixture.whenStable();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    const svg = anchor.querySelector('svg') as SVGElement;

    expect(anchor.getAttribute('href')).toBe('/lancamentos?q=Estoril');
    expect(anchor.textContent?.trim()).toBe('Ver lançamentos em Estoril');
    expect(anchor.className).toContain('text-ink');
    expect(anchor.className).toContain('min-h-[44px]');
    expect(anchor.className).toContain('font-normal');
    expect(svg.getAttribute('class')).toContain('group-hover:translate-x-1');
    expect(svg.getAttribute('class')).toContain('motion-reduce:group-hover:translate-x-0');
  });

  it('supports muted tone and optional contextSuffix without rendering empty sr-only span', async () => {
    fixture.componentRef.setInput('routerLink', '/bairros');
    fixture.componentRef.setInput('label', 'Ver índice de bairros');
    fixture.componentRef.setInput('tone', 'muted');
    fixture.componentRef.setInput('weight', 'normal');
    await fixture.whenStable();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(anchor.getAttribute('href')).toBe('/bairros');
    expect(anchor.className).toContain('text-ink-muted');
    expect(anchor.querySelector('span.sr-only')).toBeNull();
  });

  it('supports external href and external arrow variant via app-icon', async () => {
    fixture.componentRef.setInput('href', 'https://maps.google.com/?q=BH');
    fixture.componentRef.setInput('external', true);
    fixture.componentRef.setInput('label', 'Abrir rotas no Google Maps');
    fixture.componentRef.setInput('arrow', 'external');
    await fixture.whenStable();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    const icon = anchor.querySelector('app-icon') as HTMLElement | null;
    const svg = icon?.querySelector('svg') as SVGElement | null;

    expect(anchor.getAttribute('href')).toBe('https://maps.google.com/?q=BH');
    expect(anchor.classList.contains('relative')).toBe(true);
    expect(anchor.getAttribute('target')).toBe('_blank');
    expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
    expect(anchor.textContent?.trim()).toBe('Abrir rotas no Google Maps');
    expect(icon).not.toBeNull();
    expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.classList.contains('terraco-link-arrow')).toBe(true);
  });

  it('supports sectionJump links with down arrow variant via app-icon', async () => {
    fixture.componentRef.setInput('sectionJump', 'bairro-faq');
    fixture.componentRef.setInput('label', 'Ler perguntas frequentes');
    fixture.componentRef.setInput('arrow', 'down');
    await fixture.whenStable();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    const icon = anchor.querySelector('app-icon') as HTMLElement | null;
    const svg = icon?.querySelector('svg') as SVGElement | null;

    expect(anchor.getAttribute('href')).toBe('#bairro-faq');
    expect(anchor.classList.contains('relative')).toBe(true);
    expect(anchor.className).toContain('group');
    expect(icon).not.toBeNull();
    expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders optional rel and fragment attributes on internal router links', async () => {
    fixture.componentRef.setInput('routerLink', ['/bairros', 'estoril']);
    fixture.componentRef.setInput('fragment', 'bairro-lancamentos');
    fixture.componentRef.setInput('rel', 'nofollow');
    fixture.componentRef.setInput('label', 'Ver lançamentos');
    fixture.componentRef.setInput('contextSuffix', 'em Estoril');
    await fixture.whenStable();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(anchor.getAttribute('href')).toBe('/bairros/estoril#bairro-lancamentos');
    expect(anchor.getAttribute('rel')).toBe('nofollow');
    expect(anchor.textContent?.trim()).toBe('Ver lançamentos em Estoril');
  });
});
