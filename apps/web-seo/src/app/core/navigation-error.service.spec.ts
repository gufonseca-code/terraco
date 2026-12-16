import { TestBed } from '@angular/core/testing';
import { NavigationErrorService, isChunkLoadError } from './navigation-error.service';

describe('NavigationErrorService', () => {
  let service: NavigationErrorService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(NavigationErrorService);
  });

  it('stores navigation error state and clears it', () => {
    expect(service.error()).toBeNull();

    service.report('/bairros/estoril', new Error('Network offline'));
    expect(service.error()).toEqual({
      url: '/bairros/estoril',
      isChunkError: false,
    });

    service.clear();
    expect(service.error()).toBeNull();
  });

  it('detects dynamic chunk load errors across browsers', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 42 failed'))).toBe(true);
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: 'timeout' })).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Generic route error'))).toBe(false);

    service.report('/lancamentos', new Error('Failed to fetch dynamically imported module'));
    expect(service.error()).toEqual({
      url: '/lancamentos',
      isChunkError: true,
    });
  });
});
