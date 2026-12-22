import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FooterCobogoBackdropComponent } from './footer-cobogo-backdrop.component';

describe('FooterCobogoBackdropComponent', () => {
  let fixture: ComponentFixture<FooterCobogoBackdropComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [FooterCobogoBackdropComponent],
      providers: [provideZonelessChangeDetection()],
    });

    fixture = TestBed.createComponent(FooterCobogoBackdropComponent);
    await fixture.whenStable();
  });

  it('renders a lazy static backdrop image with decorative semantics and no inline SVG', () => {
    const host = fixture.nativeElement as HTMLElement;
    const img = host.querySelector('img') as HTMLImageElement | null;

    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/images/footer-cobogo-backdrop.svg');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).toBe('1440');
    expect(img?.getAttribute('height')).toBe('340');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(img?.getAttribute('decoding')).toBe('async');
    expect(img?.getAttribute('aria-hidden')).toBe('true');
    expect(img?.classList.contains('object-cover')).toBe(true);
    expect(img?.classList.contains('object-left')).toBe(true);
    expect(host.querySelectorAll('svg')).toHaveLength(0);
  });
});
