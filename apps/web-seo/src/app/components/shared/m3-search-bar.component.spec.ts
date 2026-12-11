import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  LANCAMENTOS,
  LancamentosService,
  QUICK_NEIGHBORHOODS,
  buildSearchLaunchesParamDescription,
} from '../../core';
import { M3SearchBarComponent } from './m3-search-bar.component';

describe('M3SearchBarComponent', () => {
  it('renders declarative search_launches toolparamdescription from active neighborhoods without Buritis', () => {
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(M3SearchBarComponent);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[name="q"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();

    const description = input?.getAttribute('toolparamdescription') ?? '';
    expect(description).toBe(buildSearchLaunchesParamDescription());
    for (const neighborhood of QUICK_NEIGHBORHOODS) {
      expect(description).toContain(neighborhood);
    }
    expect(description).not.toContain('Buritis');
  });
});
