import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { BairrosService, LancamentosService } from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { HeroSearchFormComponent } from './hero-search-form.component';

describe('HeroSearchFormComponent', () => {
  let fixture: ComponentFixture<HeroSearchFormComponent>;
  let component: HeroSearchFormComponent;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HeroSearchFormComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS).asReadonly(),
            quickNeighborhoods: signal([
              'Estoril',
              'Prado',
              'Santa Efigênia',
              'Serrano',
            ]).asReadonly(),
          },
        },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal(BAIRROS_BH).asReadonly(),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(HeroSearchFormComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
  });

  it('routes neighborhoodSelected directly to /lancamentos?bairro=<name>', async () => {
    await fixture.whenStable();
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.navigateToNeighborhood('  Estoril  ');

    expect(navigateSpy).toHaveBeenCalledWith(['/lancamentos'], {
      queryParams: { bairro: 'Estoril' },
    });
  });

  it('routes launchSelected directly to /lancamentos/<slug>', async () => {
    await fixture.whenStable();
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.navigateToLaunch({
      slug: 'prime-view',
      name: 'Prime View',
      bairro: 'Estoril',
      quartos: '1 e 2 quartos',
      prefix: '',
      match: 'Prime',
      suffix: ' View',
    });

    expect(navigateSpy).toHaveBeenCalledWith(['/lancamentos', 'prime-view']);
  });

  it('routes submitted known neighborhoods (accent-insensitive) to /lancamentos?bairro=<canonical>', async () => {
    await fixture.whenStable();
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.navigateToSearch('  santa efigenia  ');
    expect(navigateSpy).toHaveBeenLastCalledWith(['/lancamentos'], {
      queryParams: { bairro: 'Santa Efigênia' },
    });

    component.navigateToSearch('buritis');
    expect(navigateSpy).toHaveBeenLastCalledWith(['/lancamentos'], {
      queryParams: { bairro: 'Buritis' },
    });
  });

  it('keeps free-text submitted terms on /lancamentos?q=<term> and empty submit on /lancamentos', async () => {
    await fixture.whenStable();
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.navigateToSearch('  varanda gourmet  ');
    expect(navigateSpy).toHaveBeenLastCalledWith(['/lancamentos'], {
      queryParams: { q: 'varanda gourmet' },
    });

    component.navigateToSearch('   ');
    expect(navigateSpy).toHaveBeenLastCalledWith(['/lancamentos']);
  });
});
