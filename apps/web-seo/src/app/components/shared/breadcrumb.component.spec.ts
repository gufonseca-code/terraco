import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BreadcrumbComponent, type BreadcrumbItem } from './breadcrumb.component';

describe('BreadcrumbComponent', () => {
  let fixture: ComponentFixture<BreadcrumbComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [BreadcrumbComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(BreadcrumbComponent);
    hostEl = fixture.nativeElement as HTMLElement;
  });

  it('renders semantic breadcrumb navigation with 44x44px minimum touch targets on all links and aria-current on the active page', async () => {
    const items: readonly BreadcrumbItem[] = [
      { label: 'Início', route: '/' },
      { label: 'Bairros', route: '/bairros' },
      { label: 'Estoril' },
    ];
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('navClass', 'mb-5');
    await fixture.whenStable();

    const nav = hostEl.querySelector<HTMLElement>('nav[aria-label="Navegação estrutural"]');
    expect(nav).not.toBeNull();
    expect(nav?.classList.contains('mb-5')).toBe(true);

    const links = Array.from(hostEl.querySelectorAll<HTMLAnchorElement>('a'));
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Início', 'Bairros']);
    for (const link of links) {
      expect(link.classList.contains('min-h-[44px]')).toBe(true);
      expect(link.classList.contains('min-w-[44px]')).toBe(true);
    }

    const current = hostEl.querySelector<HTMLElement>('li[aria-current="page"]');
    expect(current?.textContent?.trim()).toBe('Estoril');
    expect(current?.classList.contains('min-h-[44px]')).toBe(true);

    const separators = hostEl.querySelectorAll('li[aria-hidden="true"]');
    expect(separators.length).toBe(2);
  });
});
