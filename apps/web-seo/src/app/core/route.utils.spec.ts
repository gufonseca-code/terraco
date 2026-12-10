import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { isCompararRoute, isCompararUrlTree } from './route.utils';

describe('route.utils', () => {
  it('matches /comparar routes with or without query params, fragments, or trailing slash', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    const router = TestBed.inject(Router);

    expect(isCompararRoute(router, '/comparar')).toBe(true);
    expect(isCompararRoute(router, '/comparar/')).toBe(true);
    expect(isCompararRoute(router, '/comparar?comparar=prime-view,horizon')).toBe(true);
    expect(isCompararRoute(router, '/comparar#tabela')).toBe(true);
    expect(isCompararUrlTree(router.parseUrl('/comparar?comparar=prime-view'))).toBe(true);
  });

  it('does not match non-/comparar routes even when they carry a ?comparar= query param', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    const router = TestBed.inject(Router);

    expect(isCompararRoute(router, '/')).toBe(false);
    expect(isCompararRoute(router, '')).toBe(false);
    expect(isCompararRoute(router, '/lancamentos')).toBe(false);
    expect(isCompararRoute(router, '/lancamentos?comparar=prime-view,horizon')).toBe(false);
    expect(isCompararRoute(router, '/bairros')).toBe(false);
    expect(isCompararRoute(router, '/comparar-outro')).toBe(false);
  });
});
