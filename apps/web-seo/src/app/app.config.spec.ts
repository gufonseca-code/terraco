import { TestBed } from '@angular/core/testing';
import { PreloadAllModules, PreloadingStrategy, Router } from '@angular/router';
import { appConfig } from './app.config';

describe('appConfig', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers],
    });
  });

  it('does not enable PreloadAllModules eager preloading', () => {
    const strategy = TestBed.inject(PreloadingStrategy, null, { optional: true });
    expect(strategy).not.toBeInstanceOf(PreloadAllModules);
  });

  it('configures the Angular Router', () => {
    const router = TestBed.inject(Router);
    expect(router).toBeDefined();
    expect(router.config.length).toBeGreaterThan(0);
  });
});
