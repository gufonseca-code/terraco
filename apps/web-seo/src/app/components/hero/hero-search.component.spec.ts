import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { terracoImageLoader } from '../../app.config';
import { LancamentosService } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { HeroSearchComponent } from './hero-search.component';

describe('HeroSearchComponent', () => {
  let fixture: ComponentFixture<HeroSearchComponent>;
  let component: HeroSearchComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HeroSearchComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: { lancamentos: signal(LANCAMENTOS).asReadonly() },
        },
      ],
    });
    fixture = TestBed.createComponent(HeroSearchComponent);
    component = fixture.componentInstance;
  });

  it('renders the featured launch editorial link with sr-only development name', async () => {
    await fixture.whenStable();

    const lead = component.leadLaunch();
    expect(lead).not.toBeNull();

    const link = fixture.nativeElement.querySelector(
      'article app-editorial-link a',
    ) as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toBe(`/lancamentos/${lead!.slug}`);
    expect(link.textContent?.trim()).toBe(`Conhecer lançamento ${lead!.nome}`);
    expect(link.querySelector('span:not(.sr-only)')?.textContent).toBe('Conhecer lançamento');
    expect(link.querySelector('span.sr-only')?.textContent).toBe(` ${lead!.nome}`);
    expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('does not mark the desktop-only hero lead image as high priority so mobile never downloads it eagerly', async () => {
    await fixture.whenStable();

    const heroImg = fixture.nativeElement.querySelector(
      '[data-testid="hero-lead-cover-image"]',
    ) as HTMLImageElement | null;
    expect(heroImg).not.toBeNull();
    expect(heroImg?.getAttribute('fetchpriority')).not.toBe('high');
    expect(heroImg?.getAttribute('loading')).toBe('lazy');
    expect(heroImg?.getAttribute('srcset')).toBeTruthy();
    expect(heroImg?.getAttribute('sizes')).toContain('1024px');
  });
});
