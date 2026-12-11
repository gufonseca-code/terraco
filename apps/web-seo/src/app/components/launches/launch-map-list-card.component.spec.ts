import { IMAGE_LOADER } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import { toLancamentoSummary } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchMapListCardComponent } from './launch-map-list-card.component';

@Component({
  imports: [LaunchMapListCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-launch-map-list-card
      [launch]="launch"
      [selected]="selected()"
      [highlighted]="highlighted()"
      (selectedOnMap)="lastSelectedSlug.set($event)"
    />
  `,
})
class TestHostComponent {
  readonly launch = toLancamentoSummary(LANCAMENTOS[0]!);
  readonly selected = signal(false);
  readonly highlighted = signal(false);
  readonly lastSelectedSlug = signal<string | null>(null);
}

describe('LaunchMapListCardComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
      ],
    });
    fixture = TestBed.createComponent(TestHostComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('rests directly on the warm canvas without white card shadow and uses zero-reflow inset ring on selection', async () => {
    const article = hostEl.querySelector<HTMLElement>('[data-map-card-slug="prime-view"]')!;
    expect(article).not.toBeNull();
    expect(article.classList.contains('bg-surface-container-lowest')).toBe(false);
    expect(article.classList.contains('shadow-card')).toBe(false);
    expect(article.classList.contains('border-2')).toBe(false);
    expect(article.classList.contains('ring-inset')).toBe(true);
    expect(article.classList.contains('ring-border-subtle')).toBe(true);

    fixture.componentInstance.selected.set(true);
    await fixture.whenStable();

    expect(article.getAttribute('data-selected')).toBe('true');
    expect(article.classList.contains('ring-2')).toBe(true);
    expect(article.classList.contains('ring-inset')).toBe(true);
    expect(article.classList.contains('ring-action')).toBe(true);
    expect(article.classList.contains('bg-action-soft/35')).toBe(true);
    expect(article.classList.contains('border-2')).toBe(false);
  });

  it('uses .terraco-media-zoom on the cover photo', () => {
    const img = hostEl.querySelector<HTMLImageElement>('article img')!;
    expect(img).not.toBeNull();
    expect(img.classList.contains('terraco-media-zoom')).toBe(true);
  });

  it('renders responsive srcset with -400w.webp and map-list thumbnail sizes via NgOptimizedImage', () => {
    const img = hostEl.querySelector<HTMLImageElement>('article img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('srcset')).toContain('-400w.webp 400w');
    expect(img?.getAttribute('srcset')).toContain('-640w.webp 640w');
    expect(img?.getAttribute('sizes')).toContain('(max-width: 1023px) calc(100vw - 48px), 176px');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(img?.getAttribute('fetchpriority')).not.toBe('high');
  });

  it('renders No mapa with appM3Button and toggles active tonal styling matching aria-pressed', async () => {
    const mapBtn = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Destacar Prime View no mapa"]',
    )!;
    expect(mapBtn).not.toBeNull();
    expect(mapBtn.getAttribute('aria-pressed')).toBe('false');
    expect(mapBtn.classList.contains('terraco-btn')).toBe(true);
    expect(mapBtn.classList.contains('bg-action-soft')).toBe(false);

    mapBtn.click();
    expect(fixture.componentInstance.lastSelectedSlug()).toBe('prime-view');

    fixture.componentInstance.selected.set(true);
    await fixture.whenStable();

    expect(mapBtn.getAttribute('aria-pressed')).toBe('true');
    expect(mapBtn.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(mapBtn.classList.contains('bg-action-soft')).toBe(true);
    expect(mapBtn.classList.contains('text-action')).toBe(true);
  });

  it('renders Ver detalhes via app-editorial-link with launch name contextSuffix and .terraco-link-arrow', () => {
    const editorialLink = hostEl.querySelector<HTMLAnchorElement>('app-editorial-link a')!;
    expect(editorialLink).not.toBeNull();
    expect(editorialLink.textContent).toContain('Ver detalhes');
    expect(editorialLink.querySelector('.sr-only')?.textContent?.trim()).toBe('Prime View');
    expect(editorialLink.querySelector('.terraco-link-arrow')).not.toBeNull();
  });
});
