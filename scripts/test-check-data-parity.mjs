import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateFloorPlanPricing } from './check-data-parity.mjs';

describe('validateFloorPlanPricing', () => {
  it('fails when a published launch defines hero precoAPartirDe with 100% unpriced floor plans and no precoStatus', () => {
    const errors = [];
    validateFloorPlanPricing(
      {
        slug: 'demo-launch',
        published: true,
        precoAPartirDe: 484676,
        plantas: [
          { id: 'plan-1', titulo: 'Tipo 49 m²' },
          { id: 'plan-2', titulo: 'Garden 56 m²' },
        ],
      },
      'launch:demo-launch',
      errors,
    );

    assert.equal(errors.length, 1);
    assert.match(errors[0], /without precoAPartirDe and omits a precoStatus rationale/i);
  });

  it('passes when at least one floor plan defines a verified precoAPartirDe', () => {
    const errors = [];
    validateFloorPlanPricing(
      {
        slug: 'horizon',
        published: true,
        precoAPartirDe: 451315,
        fluxoDireto: { valorMinimo: 451315, valorMaximo: 766440 },
        plantas: [
          { id: 'garden-52', titulo: 'Garden 52 m²', precoAPartirDe: 451315 },
          {
            id: 'tipo-54',
            titulo: 'Tipo 54 m²',
            precoFaixaMin: 451315,
            precoFaixaMax: 766440,
          },
        ],
      },
      'launch:horizon',
      errors,
    );

    assert.deepEqual(errors, []);
  });

  it('passes when unpriced floor plans have an explicit precoStatus rationale and valid range bounds', () => {
    const errors = [];
    validateFloorPlanPricing(
      {
        slug: 'brumadinho-165',
        published: true,
        precoAPartirDe: 298000,
        precoStatus: 'Pré-lançamento com tabela exata confirmada no evento.',
        fluxoDireto: { valorMinimo: 298000, valorMaximo: 420000 },
        plantas: [
          {
            id: 'layout-01',
            titulo: 'Layout 01',
            precoFaixaMin: 298000,
            precoFaixaMax: 420000,
          },
        ],
      },
      'launch:brumadinho-165',
      errors,
    );

    assert.deepEqual(errors, []);
  });

  it('rejects inverted or out-of-bounds precoFaixaMin/precoFaixaMax values', () => {
    const errors = [];
    validateFloorPlanPricing(
      {
        slug: 'bad-range',
        published: true,
        precoAPartirDe: 500000,
        precoStatus: 'Faixa em atualização.',
        fluxoDireto: { valorMinimo: 500000, valorMaximo: 900000 },
        plantas: [
          { id: 'inverted', precoFaixaMin: 800000, precoFaixaMax: 600000 },
          { id: 'out-of-bounds', precoFaixaMin: 400000, precoFaixaMax: 950000 },
        ],
      },
      'launch:bad-range',
      errors,
    );

    assert.equal(errors.length, 2);
    assert.match(errors[0], /cannot exceed precoFaixaMax/i);
    assert.match(errors[1], /outside fluxoDireto bounds/i);
  });
});
