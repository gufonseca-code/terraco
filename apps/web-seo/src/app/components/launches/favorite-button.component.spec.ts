import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { STORAGE_KEY } from '../../core';
import { FavoriteButtonComponent } from './favorite-button.component';

describe('FavoriteButtonComponent', () => {
  let fixture: ComponentFixture<FavoriteButtonComponent>;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [FavoriteButtonComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(FavoriteButtonComponent);
    fixture.componentRef.setInput('slug', 'prime-view');
    fixture.componentRef.setInput('nome', 'Prime View');
  });

  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('keeps a stable aria-label while toggling aria-pressed between false and true', async () => {
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const expectedLabel = 'Salvar Prime View nos favoritos';

    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe(expectedLabel);

    button.click();
    await fixture.whenStable();

    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe(expectedLabel);

    button.click();
    await fixture.whenStable();

    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe(expectedLabel);
  });
});
