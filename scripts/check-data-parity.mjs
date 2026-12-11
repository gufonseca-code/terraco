#!/usr/bin/env node
/**
 * Strict catalog integrity gate for Terraço.
 *
 * Validates single-source TypeScript catalog modules
 * (`apps/web-seo/src/app/core/lancamentos.data.ts` and
 * `apps/web-seo/src/app/core/bairros.data.ts`) against:
 *   1. Required schema fields, unique slugs, and no binary/base64 payloads.
 *   2. Direct-flow simulator math (`fluxoDireto` bounds, `precoAPartirDe` alignment,
 *      100% hybrid percentage sum) and structured pricing validity dates (`tabelaValidadeAte`).
 *   3. Actual `.webp` and Open Graph `.jpg` image files on disk using `sharp`.
 *   4. `scripts/media-manifest.json` coverage and dimension parity.
 *
 * Flags / env overrides for pricing expiry handling:
 *   --warn-expired-pricing       (or CHECK_PRICING_EXPIRY_MODE=warn)
 *   --expiry-grace-days=<N>      (or CHECK_PRICING_EXPIRY_GRACE_DAYS=<N>, default: 0)
 *   --reference-date=YYYY-MM-DD  (or CHECK_REFERENCE_DATE=YYYY-MM-DD, default: today UTC)
 *
 * Exits 1 on any error, missing file, dimension mismatch, or stale manifest entry.
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { loadCatalog } from './catalog-loader.mjs';
import { parseCliArgs, ROOT_DIR } from './lib/script-utils.mjs';

const PUBLIC_DIR = path.join(ROOT_DIR, 'apps/web-seo/public');
const MANIFEST_PATH = path.join(ROOT_DIR, 'scripts/media-manifest.json');
const SLUG_REGEX = /^[a-z0-9-]+$/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const BR_VALIDITY_DATE_REGEX = /v[áa]lida\s+at[ée]\s+(\d{2})\/(\d{2})\/(\d{4})/i;
const VALID_COR_CAPA = new Set(['moss', 'ipe', 'guava']);
const VALID_DIRECT_PLANS = new Set(['equal', 'hybrid']);
const MS_PER_DAY = 86_400_000;
const PERCENT_TOLERANCE = 1e-6;
const PRICE_PER_SQM_ROUNDING_TOLERANCE = 0.02;
const BRL_AMOUNT_REGEX = /R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)/gi;

function extractBrlAmounts(text) {
  if (!isNonEmptyString(text)) return [];
  const amounts = [];
  for (const match of text.matchAll(BRL_AMOUNT_REGEX)) {
    const parsed = Number.parseFloat(match[1].replace(/\./g, '').replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      amounts.push(parsed);
    }
  }
  return amounts;
}

function parseMaxArea(metragem) {
  if (!isNonEmptyString(metragem)) return null;
  const matches = metragem.match(/\d+(?:[.,]\d+)?/g);
  if (!matches || matches.length === 0) return null;
  const values = matches
    .map((token) => Number.parseFloat(token.replace(',', '.')))
    .filter((value) => Number.isFinite(value) && value > 0);
  return values.length > 0 ? Math.max(...values) : null;
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseIsoCalendarDate(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const match = ISO_DATE_REGEX.exec(dateStr.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const utcMs = Date.UTC(year, month - 1, day);
  const date = new Date(utcMs);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { iso: dateStr.trim(), utcMs };
}

function resolvePricingCheckOptions() {
  const args = parseCliArgs(process.argv.slice(2), {
    'warn-expired-pricing': { type: 'boolean', default: false },
    'expiry-grace-days': { type: 'string' },
    'reference-date': { type: 'string' },
  });

  const warnExpiredPricing =
    Boolean(args['warn-expired-pricing']) ||
    (process.env.CHECK_PRICING_EXPIRY_MODE ?? '').toLowerCase() === 'warn';

  const rawGrace = args['expiry-grace-days'] ?? process.env.CHECK_PRICING_EXPIRY_GRACE_DAYS ?? '0';
  const graceDays = Number.parseInt(String(rawGrace), 10);
  if (!Number.isInteger(graceDays) || graceDays < 0) {
    throw new Error(
      `Invalid --expiry-grace-days / CHECK_PRICING_EXPIRY_GRACE_DAYS value: "${rawGrace}" (expected non-negative integer)`,
    );
  }

  const rawRefDate =
    args['reference-date'] ??
    process.env.CHECK_REFERENCE_DATE ??
    new Date().toISOString().slice(0, 10);
  const referenceDate = parseIsoCalendarDate(String(rawRefDate));
  if (!referenceDate) {
    throw new Error(
      `Invalid --reference-date / CHECK_REFERENCE_DATE value: "${rawRefDate}" (expected YYYY-MM-DD)`,
    );
  }

  return { warnExpiredPricing, graceDays, referenceDate };
}

function validateDirectFlow(launch, label, options, errors, warnings) {
  const fluxo = launch?.fluxoDireto;
  if (fluxo === undefined) {
    return;
  }
  if (fluxo === null || typeof fluxo !== 'object') {
    errors.push(`${label}.fluxoDireto: must be an object`);
    return;
  }

  const field = (name) => `${label}.fluxoDireto.${name}`;

  const {
    valorMinimo,
    valorPadrao,
    valorMaximo,
    passo,
    sinalPercentual,
    sinalParcelas,
    prazosMeses,
    planosDisponiveis,
    planoPadrao,
    planoHibridoMensalPercentual,
    planoHibridoAnualPercentual,
    planoHibridoAnuaisMeses,
    planoHibridoChavesPercentual,
    tabelaValidadeAte,
    observacao,
  } = fluxo;

  const hasValidBounds =
    isFiniteNumber(valorMinimo) &&
    valorMinimo > 0 &&
    isFiniteNumber(valorPadrao) &&
    valorPadrao > 0 &&
    isFiniteNumber(valorMaximo) &&
    valorMaximo > 0;

  if (!hasValidBounds) {
    errors.push(
      `${label}.fluxoDireto: valorMinimo (${valorMinimo}), valorPadrao (${valorPadrao}), and valorMaximo (${valorMaximo}) must be positive finite numbers`,
    );
  } else {
    if (valorMinimo > valorPadrao || valorPadrao > valorMaximo) {
      errors.push(
        `${field('valorPadrao')}: ${valorPadrao} must satisfy valorMinimo (${valorMinimo}) <= valorPadrao <= valorMaximo (${valorMaximo})`,
      );
    }
    if (isFiniteNumber(launch?.precoAPartirDe)) {
      if (launch.precoAPartirDe < valorMinimo || launch.precoAPartirDe > valorMaximo) {
        errors.push(
          `${label}.precoAPartirDe (${launch.precoAPartirDe}) falls outside fluxoDireto bounds [${valorMinimo}, ${valorMaximo}]`,
        );
      }
    }
  }

  if (!isFiniteNumber(passo) || passo <= 0) {
    errors.push(`${field('passo')}: must be a positive finite number (got ${passo})`);
  }

  if (!isPositiveInteger(sinalParcelas)) {
    errors.push(`${field('sinalParcelas')}: must be a positive integer (got ${sinalParcelas})`);
  }

  const validPrazos =
    Array.isArray(prazosMeses) && prazosMeses.length > 0 && prazosMeses.every(isPositiveInteger);
  if (!validPrazos) {
    errors.push(`${field('prazosMeses')}: must be a non-empty array of positive integers`);
  }

  let validPlanosDisponiveis = false;
  if (planosDisponiveis !== undefined) {
    validPlanosDisponiveis =
      Array.isArray(planosDisponiveis) &&
      planosDisponiveis.length > 0 &&
      planosDisponiveis.every((plan) => VALID_DIRECT_PLANS.has(plan)) &&
      new Set(planosDisponiveis).size === planosDisponiveis.length;
    if (!validPlanosDisponiveis) {
      errors.push(
        `${field('planosDisponiveis')}: must be a non-empty array of unique values in ['equal', 'hybrid']`,
      );
    }
  }

  if (planoPadrao !== undefined) {
    if (!VALID_DIRECT_PLANS.has(planoPadrao)) {
      errors.push(`${field('planoPadrao')}: must be 'equal' or 'hybrid' (got ${planoPadrao})`);
    } else if (validPlanosDisponiveis && !planosDisponiveis.includes(planoPadrao)) {
      errors.push(
        `${field('planoPadrao')}: "${planoPadrao}" must be included in planosDisponiveis ([${planosDisponiveis.join(', ')}])`,
      );
    }
  }

  const validAnnualMonths =
    Array.isArray(planoHibridoAnuaisMeses) && planoHibridoAnuaisMeses.every(isPositiveInteger);
  if (!validAnnualMonths) {
    errors.push(`${field('planoHibridoAnuaisMeses')}: must be an array of positive integers`);
  } else if (validPrazos) {
    const maxTerm = Math.max(...prazosMeses);
    for (const month of planoHibridoAnuaisMeses) {
      if (month > maxTerm) {
        errors.push(
          `${field('planoHibridoAnuaisMeses')}: balloon month ${month} exceeds max term (${maxTerm} meses)`,
        );
      }
    }
  }

  const pctFields = [
    ['sinalPercentual', sinalPercentual],
    ['planoHibridoMensalPercentual', planoHibridoMensalPercentual],
    ['planoHibridoAnualPercentual', planoHibridoAnualPercentual],
    ['planoHibridoChavesPercentual', planoHibridoChavesPercentual],
  ];
  let allPctValid = true;
  for (const [pctName, pctVal] of pctFields) {
    if (!isFiniteNumber(pctVal) || pctVal < 0) {
      errors.push(`${field(pctName)}: must be a non-negative finite number (got ${pctVal})`);
      allPctValid = false;
    }
  }

  if (allPctValid && validAnnualMonths) {
    const annualCount = planoHibridoAnuaisMeses.length;
    const annualTotal = planoHibridoAnualPercentual * annualCount;
    const sum =
      sinalPercentual + planoHibridoMensalPercentual + annualTotal + planoHibridoChavesPercentual;
    if (Math.abs(sum - 100) > PERCENT_TOLERANCE) {
      errors.push(
        `${label}.fluxoDireto: hybrid payment percentages must sum to 100%, got ${Number(sum.toFixed(4))}% (sinal=${sinalPercentual}% + mensal=${planoHibridoMensalPercentual}% + anuais=${planoHibridoAnualPercentual}%x${annualCount} + chaves=${planoHibridoChavesPercentual}%)`,
      );
    }
  }

  // Validate structured pricing validity date and alignment with observacao copy
  const observacaoDateMatch =
    typeof observacao === 'string' ? BR_VALIDITY_DATE_REGEX.exec(observacao) : null;
  const observacaoIsoDate = observacaoDateMatch
    ? `${observacaoDateMatch[3]}-${observacaoDateMatch[2]}-${observacaoDateMatch[1]}`
    : null;

  if (tabelaValidadeAte !== undefined) {
    const parsedExpiry = parseIsoCalendarDate(tabelaValidadeAte);
    if (!parsedExpiry) {
      errors.push(
        `${field('tabelaValidadeAte')}: invalid ISO date "${tabelaValidadeAte}" (expected YYYY-MM-DD)`,
      );
    } else {
      if (observacaoIsoDate && observacaoIsoDate !== parsedExpiry.iso) {
        errors.push(
          `${field('observacao')}: mentions validity date ${observacaoDateMatch[1]}/${observacaoDateMatch[2]}/${observacaoDateMatch[3]} (${observacaoIsoDate}) which conflicts with tabelaValidadeAte (${parsedExpiry.iso})`,
        );
      }

      const daysPast = Math.floor((options.referenceDate.utcMs - parsedExpiry.utcMs) / MS_PER_DAY);
      if (daysPast > 0) {
        const message = `${field('tabelaValidadeAte')}: pricing table expired on ${parsedExpiry.iso} (${daysPast} day(s) before ${options.referenceDate.iso})`;
        if (options.warnExpiredPricing || daysPast <= options.graceDays) {
          warnings.push(
            `${message} [allowed via ${options.warnExpiredPricing ? '--warn-expired-pricing' : `--expiry-grace-days=${options.graceDays}`}]`,
          );
        } else {
          errors.push(
            `${message}. Update pricing table & tabelaValidadeAte, or pass --warn-expired-pricing / --expiry-grace-days=<N> for urgent hotfixes.`,
          );
        }
      }
    }
  } else if (observacaoIsoDate) {
    errors.push(
      `${field('tabelaValidadeAte')}: observacao embeds validity date ${observacaoDateMatch[1]}/${observacaoDateMatch[2]}/${observacaoDateMatch[3]} without a structured tabelaValidadeAte: '${observacaoIsoDate}' field`,
    );
  }
}

export function validateFloorPlanPricing(launch, label, errors) {
  if (!Array.isArray(launch?.plantas) || launch.plantas.length === 0) {
    return;
  }

  const fluxo = launch?.fluxoDireto;
  const hasFluxoBounds =
    fluxo &&
    typeof fluxo === 'object' &&
    isFiniteNumber(fluxo.valorMinimo) &&
    isFiniteNumber(fluxo.valorMaximo) &&
    fluxo.valorMinimo > 0 &&
    fluxo.valorMaximo >= fluxo.valorMinimo;

  let pricedPlanCount = 0;

  for (const [pIdx, planta] of launch.plantas.entries()) {
    const planLabel = `${label}.plantas[${pIdx}]`;

    if (planta?.precoAPartirDe !== undefined) {
      if (!isFiniteNumber(planta.precoAPartirDe) || planta.precoAPartirDe <= 0) {
        errors.push(
          `${planLabel}.precoAPartirDe: must be a positive finite number (got ${planta.precoAPartirDe})`,
        );
      } else {
        pricedPlanCount += 1;
      }
    }

    const hasMin = planta?.precoFaixaMin !== undefined;
    const hasMax = planta?.precoFaixaMax !== undefined;
    if (hasMin || hasMax) {
      if (
        !isFiniteNumber(planta?.precoFaixaMin) ||
        planta.precoFaixaMin <= 0 ||
        !isFiniteNumber(planta?.precoFaixaMax) ||
        planta.precoFaixaMax <= 0
      ) {
        errors.push(
          `${planLabel}: precoFaixaMin (${planta?.precoFaixaMin}) and precoFaixaMax (${planta?.precoFaixaMax}) must both be positive finite numbers when either is provided`,
        );
      } else if (planta.precoFaixaMin > planta.precoFaixaMax) {
        errors.push(
          `${planLabel}: precoFaixaMin (${planta.precoFaixaMin}) cannot exceed precoFaixaMax (${planta.precoFaixaMax})`,
        );
      } else if (
        hasFluxoBounds &&
        (planta.precoFaixaMin < fluxo.valorMinimo || planta.precoFaixaMax > fluxo.valorMaximo)
      ) {
        errors.push(
          `${planLabel}: precoFaixa [${planta.precoFaixaMin}, ${planta.precoFaixaMax}] falls outside fluxoDireto bounds [${fluxo.valorMinimo}, ${fluxo.valorMaximo}]`,
        );
      }
    }
  }

  const isPublished = launch?.published !== false;
  const hasHeroPrice = isFiniteNumber(launch?.precoAPartirDe) && launch.precoAPartirDe > 0;

  if (
    isPublished &&
    hasHeroPrice &&
    pricedPlanCount === 0 &&
    !isNonEmptyString(launch?.precoStatus)
  ) {
    errors.push(
      `${label}: published launch defines hero precoAPartirDe (${launch.precoAPartirDe}) but leaves all ${launch.plantas.length} floor plans without precoAPartirDe and omits a precoStatus rationale`,
    );
  }
}

function isRemoteUrl(url) {
  return /^https?:\/\//i.test(url);
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function collectDeclaredPlanUnitNumbers(plantas) {
  const units = new Set();
  for (const planta of plantas ?? []) {
    if (!isNonEmptyString(planta?.unidades)) continue;
    const normalized = normalizeText(planta.unidades);
    for (const rangeMatch of normalized.matchAll(/\b(\d{3,4})\s+a\s+(\d{3,4})\b/g)) {
      const start = Number.parseInt(rangeMatch[1], 10);
      const end = Number.parseInt(rangeMatch[2], 10);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        units.add(String(start));
        units.add(String(end));
        if (end - start <= 20) {
          for (let n = start; n <= end; n += 1) {
            units.add(String(n));
          }
        }
      }
    }
    for (const tokenMatch of normalized.matchAll(/\b(\d{3,4})\b/g)) {
      units.add(tokenMatch[1]);
    }
  }
  return units;
}

function collectLaunchCopyTexts(launch) {
  const texts = [];
  if (isNonEmptyString(launch?.resumo)) texts.push(launch.resumo);
  if (Array.isArray(launch?.diferenciais)) texts.push(...launch.diferenciais);
  if (Array.isArray(launch?.pilares)) {
    for (const pilar of launch.pilares) {
      if (Array.isArray(pilar?.itens)) texts.push(...pilar.itens);
      if (Array.isArray(pilar?.subgrupos)) {
        for (const subgrupo of pilar.subgrupos) {
          if (Array.isArray(subgrupo?.itens)) texts.push(...subgrupo.itens);
        }
      }
    }
  }
  if (Array.isArray(launch?.faqs)) {
    for (const faq of launch.faqs) {
      if (isNonEmptyString(faq?.pergunta)) texts.push(faq.pergunta);
      if (isNonEmptyString(faq?.resposta)) texts.push(faq.resposta);
    }
  }
  return texts;
}

function assertNoBinaryOrBase64(value, fieldPath, errors) {
  if (value === null || value === undefined) return;
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    errors.push(`${fieldPath}: binary payload is forbidden`);
    return;
  }
  if (typeof value === 'string') {
    if (/^data:[^;]+;base64,/i.test(value.trim())) {
      errors.push(`${fieldPath}: base64 data URI is forbidden`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoBinaryOrBase64(item, `${fieldPath}[${idx}]`, errors));
    return;
  }
  if (typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      assertNoBinaryOrBase64(val, `${fieldPath}.${key}`, errors);
    }
  }
}

function buildManifestIndex(manifest) {
  const index = new Map();

  if (manifest?.launches && typeof manifest.launches === 'object') {
    for (const entry of Object.values(manifest.launches)) {
      const records = [
        entry?.cover,
        ...(Array.isArray(entry?.gallery) ? entry.gallery : []),
        ...(Array.isArray(entry?.plantas) ? entry.plantas : []),
      ].filter(Boolean);

      for (const rec of records) {
        if (isNonEmptyString(rec.localPath)) {
          index.set(rec.localPath, rec);
        }
      }
    }
  }

  if (manifest?.site && typeof manifest.site === 'object') {
    for (const rec of Object.values(manifest.site)) {
      if (isNonEmptyString(rec?.localPath)) {
        index.set(rec.localPath, rec);
      }
    }
  }

  if (manifest?.og && typeof manifest.og === 'object') {
    const ogRecords = [
      manifest.og.default,
      ...Object.values(manifest.og.launches ?? {}),
      ...Object.values(manifest.og.bairros ?? {}),
    ].filter(Boolean);

    for (const rec of ogRecords) {
      if (isNonEmptyString(rec.localPath)) {
        index.set(rec.localPath, rec);
      }
    }
  }

  return index;
}

async function main() {
  const options = resolvePricingCheckOptions();
  const errors = [];
  const warnings = [];
  const { launches, bairros } = await loadCatalog();

  if (launches.length === 0) {
    errors.push('lancamentos.data.ts exports an empty LANCAMENTOS array');
  }
  if (bairros.length === 0) {
    errors.push('bairros.data.ts exports an empty BAIRROS_BH array');
  }

  let manifest = null;
  if (!existsSync(MANIFEST_PATH)) {
    errors.push('Missing scripts/media-manifest.json (run "npm run media:optimize")');
  } else {
    try {
      manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
    } catch (err) {
      errors.push(`Invalid JSON in scripts/media-manifest.json: ${err.message}`);
    }
  }

  const manifestIndex = manifest ? buildManifestIndex(manifest) : new Map();
  const imageChecks = [];

  const queueImageCheck = ({ owner, url, width, height, expectedExt }) => {
    if (!isNonEmptyString(url)) {
      errors.push(`${owner}: missing image URL`);
      return;
    }
    const pathname = decodeURIComponent(url.split('?')[0]).toLowerCase();
    if (expectedExt === 'webp' && !pathname.endsWith('.webp')) {
      errors.push(`${owner}: expected .webp image URL, got "${url}"`);
    } else if (expectedExt === 'jpeg' && !/\.jpe?g$/i.test(pathname)) {
      errors.push(`${owner}: expected .jpg/.jpeg image URL, got "${url}"`);
    }

    if (!isPositiveInteger(width) || !isPositiveInteger(height)) {
      errors.push(
        `${owner} (${url}): missing valid positive integer width/height (got ${width}x${height})`,
      );
      return;
    }

    if (!isRemoteUrl(url)) {
      imageChecks.push({ owner, url, width, height });
    }
  };

  // 1. Validate launches
  const seenLaunchSlugs = new Set();
  const seenLaunchFaqSignatures = new Map();
  const requiredLaunchStringFields = [
    'slug',
    'nome',
    'tagline',
    'bairro',
    'cidade',
    'uf',
    'endereco',
    'badge',
    'quartos',
    'metragem',
    'tipologias',
    'vagas',
    'resumo',
    'imagem',
    'imagemAlt',
    'whatsappMensagem',
  ];

  for (const [idx, launch] of launches.entries()) {
    const label = isNonEmptyString(launch?.slug) ? `launch:${launch.slug}` : `launch[${idx}]`;

    if (!isNonEmptyString(launch?.slug) || !SLUG_REGEX.test(launch.slug)) {
      errors.push(`${label}: invalid slug "${launch?.slug}"`);
    } else if (seenLaunchSlugs.has(launch.slug)) {
      errors.push(`${label}: duplicate launch slug "${launch.slug}"`);
    } else {
      seenLaunchSlugs.add(launch.slug);
    }

    for (const field of requiredLaunchStringFields) {
      if (!isNonEmptyString(launch?.[field])) {
        errors.push(`${label}: missing required string field "${field}"`);
      }
    }

    if (launch?.published !== false) {
      if (!isNonEmptyString(launch?.construtora)) {
        errors.push(`${label}: published launch missing non-empty "construtora"`);
      }
      if (!isNonEmptyString(launch?.entrega)) {
        errors.push(`${label}: published launch missing non-empty "entrega"`);
      }
    }

    if (launch?.fluxoDireto && typeof launch.fluxoDireto === 'object') {
      const { valorMinimo, valorPadrao, valorMaximo } = launch.fluxoDireto;
      if (
        typeof launch.precoAPartirDe === 'number' &&
        typeof valorMinimo === 'number' &&
        valorMinimo < launch.precoAPartirDe
      ) {
        errors.push(
          `${label}: fluxoDireto.valorMinimo (${valorMinimo}) cannot be lower than precoAPartirDe (${launch.precoAPartirDe})`,
        );
      }
      if (
        typeof valorMinimo === 'number' &&
        typeof valorPadrao === 'number' &&
        valorPadrao < valorMinimo
      ) {
        errors.push(
          `${label}: fluxoDireto.valorPadrao (${valorPadrao}) cannot be lower than valorMinimo (${valorMinimo})`,
        );
      }
      if (
        typeof valorPadrao === 'number' &&
        typeof valorMaximo === 'number' &&
        valorMaximo < valorPadrao
      ) {
        errors.push(
          `${label}: fluxoDireto.valorMaximo (${valorMaximo}) cannot be lower than valorPadrao (${valorPadrao})`,
        );
      }
    }

    if (
      isNonEmptyString(launch?.precoMetroQuadrado) &&
      isFiniteNumber(launch?.precoAPartirDe) &&
      launch.precoAPartirDe > 0 &&
      isNonEmptyString(launch?.metragem)
    ) {
      const claimedRates = extractBrlAmounts(launch.precoMetroQuadrado);
      const maxArea = parseMaxArea(launch.metragem);
      if (claimedRates.length > 0 && maxArea !== null) {
        const minClaimedRate = Math.min(...claimedRates);
        const maxImpliedFloor = minClaimedRate * maxArea;
        const minAllowedFloor = launch.precoAPartirDe * (1 - PRICE_PER_SQM_ROUNDING_TOLERANCE);
        if (maxImpliedFloor < minAllowedFloor) {
          errors.push(
            `${label}: precoMetroQuadrado ("${launch.precoMetroQuadrado}") implies at most R$ ${Math.round(maxImpliedFloor)} over ${maxArea} m², below precoAPartirDe (${launch.precoAPartirDe}) beyond ${Math.round(PRICE_PER_SQM_ROUNDING_TOLERANCE * 100)}% rounding tolerance`,
          );
        }
      }
    }

    if (Array.isArray(launch?.plantas) && launch.plantas.length > 0) {
      const copyTexts = collectLaunchCopyTexts(launch);
      const declaredUnits = collectDeclaredPlanUnitNumbers(launch.plantas);
      if (declaredUnits.size > 0) {
        const unitRefPattern = /\b(?:apto?\.?|apartamento|unidade)\s+(\d{3,4})\b/gi;
        for (const text of copyTexts) {
          for (const match of text.matchAll(unitRefPattern)) {
            if (!declaredUnits.has(match[1])) {
              errors.push(`${label}: copy cites "${match[0]}" which is not declared in plantas`);
            }
          }
        }
      }

      const allPlansMentionBalcony = launch.plantas.every((planta) =>
        normalizeText(
          `${planta?.titulo ?? ''} ${planta?.quartos ?? ''} ${planta?.destaque ?? ''}`,
        ).includes('varanda'),
      );
      if (!allPlansMentionBalcony) {
        const blanketBalconyPattern =
          /\b(?:varandas?\s+em\s+todas\s+as\s+unidades|todas\s+com\s+varanda)\b/i;
        for (const text of copyTexts) {
          if (blanketBalconyPattern.test(normalizeText(text))) {
            errors.push(
              `${label}: copy claims balconies in all units, but at least one floor plan omits balconies`,
            );
          }
        }
      }
    }

    if (!VALID_COR_CAPA.has(launch?.corCapa)) {
      errors.push(`${label}: invalid corCapa "${launch?.corCapa}"`);
    }
    if (!Array.isArray(launch?.tags) || launch.tags.length === 0) {
      errors.push(`${label}: tags must be a non-empty array`);
    }
    if (!Array.isArray(launch?.diferenciais) || launch.diferenciais.length === 0) {
      errors.push(`${label}: diferenciais must be a non-empty array`);
    }
    if (!Array.isArray(launch?.faqs) || launch.faqs.length === 0) {
      errors.push(`${label}: faqs must be a non-empty array`);
    } else {
      const normalizedQuestions = [];
      for (const [fIdx, faq] of launch.faqs.entries()) {
        if (!isNonEmptyString(faq?.pergunta) || !isNonEmptyString(faq?.resposta)) {
          errors.push(`${label}.faqs[${fIdx}]: pergunta and resposta must be non-empty strings`);
        } else {
          normalizedQuestions.push(faq.pergunta.trim().toLowerCase());
        }
      }
      if (normalizedQuestions.length === launch.faqs.length) {
        const signature = JSON.stringify(normalizedQuestions);
        const existingOwner = seenLaunchFaqSignatures.get(signature);
        if (existingOwner) {
          errors.push(
            `${label}: faqs question list duplicates ${existingOwner} (each launch must have unique property-specific FAQs)`,
          );
        } else {
          seenLaunchFaqSignatures.set(signature, label);
        }
      }
    }

    assertNoBinaryOrBase64(launch, label, errors);
    validateDirectFlow(launch, label, options, errors, warnings);
    validateFloorPlanPricing(launch, label, errors);

    queueImageCheck({
      owner: `${label}.cover`,
      url: launch?.imagem,
      width: launch?.imagemWidth,
      height: launch?.imagemHeight,
      expectedExt: 'webp',
    });

    if (launch?.ogImage !== undefined) {
      queueImageCheck({
        owner: `${label}.ogImage`,
        url: launch.ogImage,
        width: launch.ogImageWidth,
        height: launch.ogImageHeight,
        expectedExt: 'jpeg',
      });
    }

    if (Array.isArray(launch?.galeria)) {
      for (const [gIdx, item] of launch.galeria.entries()) {
        if (!isNonEmptyString(item?.alt)) {
          errors.push(`${label}.galeria[${gIdx}]: missing alt text`);
        }
        queueImageCheck({
          owner: `${label}.galeria[${gIdx}]`,
          url: item?.url,
          width: item?.width,
          height: item?.height,
          expectedExt: 'webp',
        });
      }
    }

    if (Array.isArray(launch?.plantas)) {
      for (const [pIdx, planta] of launch.plantas.entries()) {
        if (!isNonEmptyString(planta?.id)) {
          errors.push(`${label}.plantas[${pIdx}]: missing id`);
        }
        if (!isNonEmptyString(planta?.titulo)) {
          errors.push(`${label}.plantas[${pIdx}]: missing titulo`);
        }
        if (!isNonEmptyString(planta?.alt)) {
          errors.push(`${label}.plantas[${pIdx}]: missing alt text`);
        }
        queueImageCheck({
          owner: `${label}.plantas[${pIdx}]`,
          url: planta?.imagem,
          width: planta?.width,
          height: planta?.height,
          expectedExt: 'webp',
        });
      }
    }

    if (manifest && isNonEmptyString(launch?.slug)) {
      const manifestLaunch = manifest.launches?.[launch.slug];
      if (!manifestLaunch) {
        errors.push(
          `${label}: missing entry in scripts/media-manifest.json (run "npm run media:optimize")`,
        );
      } else if (manifestLaunch.cover?.localPath !== launch.imagem) {
        errors.push(
          `${label}: manifest cover localPath mismatch (ts=${launch.imagem}, manifest=${manifestLaunch.cover?.localPath ?? 'missing'})`,
        );
      }

      if (isNonEmptyString(launch?.ogImage) && !isRemoteUrl(launch.ogImage)) {
        const manifestOg = manifest.og?.launches?.[launch.slug];
        if (!manifestOg || manifestOg.localPath !== launch.ogImage) {
          errors.push(
            `${label}: missing or mismatched og.launches["${launch.slug}"] entry in scripts/media-manifest.json`,
          );
        }
      }
    }
  }

  // 2. Validate bairros
  const seenBairroSlugs = new Set();
  const requiredBairroStringFields = [
    'slug',
    'nome',
    'regiao',
    'cidade',
    'uf',
    'tituloSeo',
    'descricaoSeo',
    'resumo',
    'mobilidade',
    'servicos',
    'perfilImoveis',
  ];

  for (const [idx, bairro] of bairros.entries()) {
    const label = isNonEmptyString(bairro?.slug) ? `bairro:${bairro.slug}` : `bairro[${idx}]`;

    if (!isNonEmptyString(bairro?.slug) || !SLUG_REGEX.test(bairro.slug)) {
      errors.push(`${label}: invalid slug "${bairro?.slug}"`);
    } else if (seenBairroSlugs.has(bairro.slug)) {
      errors.push(`${label}: duplicate bairro slug "${bairro.slug}"`);
    } else {
      seenBairroSlugs.add(bairro.slug);
    }

    for (const field of requiredBairroStringFields) {
      if (!isNonEmptyString(bairro?.[field])) {
        errors.push(`${label}: missing required string field "${field}"`);
      }
    }

    if (!Array.isArray(bairro?.matchBairros) || bairro.matchBairros.length === 0) {
      errors.push(`${label}: matchBairros must be a non-empty array`);
    }
    if (!Array.isArray(bairro?.faqs) || bairro.faqs.length === 0) {
      errors.push(`${label}: faqs must be a non-empty array`);
    } else {
      for (const [fIdx, faq] of bairro.faqs.entries()) {
        if (!isNonEmptyString(faq?.pergunta) || !isNonEmptyString(faq?.resposta)) {
          errors.push(`${label}.faqs[${fIdx}]: pergunta and resposta must be non-empty strings`);
        }
      }
    }

    const publishedLaunches = launches.filter((item) => item?.published !== false);
    const directMatches = publishedLaunches.filter((item) =>
      (bairro?.matchBairros ?? []).some(
        (name) => normalizeText(name) === normalizeText(item?.bairro),
      ),
    );
    const nearbyMatches = publishedLaunches.filter((item) =>
      (bairro?.nearbyBairros ?? []).some(
        (name) => normalizeText(name) === normalizeText(item?.bairro),
      ),
    );
    const relevantLaunches = directMatches.length > 0 ? directMatches : nearbyMatches;

    if (relevantLaunches.length > 0) {
      const guideText = normalizeText(
        [
          bairro?.perfilImoveis ?? '',
          ...(bairro?.faqs ?? []).map((faq) => faq?.resposta ?? ''),
        ].join(' '),
      );

      const launchesMentionBalcony = relevantLaunches.some((item) => {
        const planText = (item?.plantas ?? [])
          .map((p) => `${p?.titulo ?? ''} ${p?.quartos ?? ''} ${p?.destaque ?? ''}`)
          .join(' ');
        return normalizeText(`${item?.tipologias ?? ''} ${planText}`).includes('varanda');
      });
      if (!launchesMentionBalcony && /\bvarandas?\b/.test(guideText)) {
        errors.push(
          `${label}: guide copy mentions balconies ("varanda"), but matched/nearby launches do not`,
        );
      }

      const launchesClaimFurnishedLeisure = relevantLaunches.some((item) =>
        /\b(?:mobiliad[oa]s?|decorad[oa]s?)\b/.test(
          normalizeText(
            [
              item?.resumo ?? '',
              ...(item?.diferenciais ?? []),
              ...(item?.pilares ?? []).flatMap((p) => p?.itens ?? []),
            ].join(' '),
          ),
        ),
      );
      if (
        !launchesClaimFurnishedLeisure &&
        /\blazer\s+completo\s+entregue\s+(?:mobiliad[oa]|decorad[oa])\b/.test(guideText)
      ) {
        errors.push(
          `${label}: guide copy claims furnished/decorated leisure not declared by matched/nearby launches`,
        );
      }

      const launchesOfferThreeBedrooms = relevantLaunches.some((item) =>
        /\b3\s+(?:quartos|suites)\b/.test(
          normalizeText(
            [
              item?.quartos ?? '',
              item?.tipologias ?? '',
              ...(item?.plantas ?? []).map((p) => `${p?.categoria ?? ''} ${p?.quartos ?? ''}`),
            ].join(' '),
          ),
        ),
      );
      if (!launchesOfferThreeBedrooms && /\b3\s+quartos\b/.test(guideText)) {
        errors.push(
          `${label}: guide copy advertises 3-bedroom apartments not offered by matched/nearby launches`,
        );
      }
    }

    assertNoBinaryOrBase64(bairro, label, errors);

    if (!bairro?.media || typeof bairro.media !== 'object') {
      errors.push(`${label}: missing required media object`);
    } else {
      if (!isNonEmptyString(bairro.media.alt)) {
        errors.push(`${label}.media: missing alt text`);
      }
      if (!isNonEmptyString(bairro.media.caption)) {
        errors.push(`${label}.media: missing caption`);
      }
      queueImageCheck({
        owner: `${label}.media`,
        url: bairro.media.url,
        width: bairro.media.width,
        height: bairro.media.height,
        expectedExt: 'webp',
      });

      if (bairro.media.ogImage !== undefined) {
        queueImageCheck({
          owner: `${label}.media.ogImage`,
          url: bairro.media.ogImage,
          width: bairro.media.ogImageWidth,
          height: bairro.media.ogImageHeight,
          expectedExt: 'jpeg',
        });

        if (manifest && isNonEmptyString(bairro.slug) && !isRemoteUrl(bairro.media.ogImage)) {
          const manifestOg = manifest.og?.bairros?.[bairro.slug];
          if (!manifestOg || manifestOg.localPath !== bairro.media.ogImage) {
            errors.push(
              `${label}: missing or mismatched og.bairros["${bairro.slug}"] entry in scripts/media-manifest.json`,
            );
          }
        }
      }
    }
  }

  // 3. Validate default OG image in manifest
  if (manifest) {
    if (!manifest.og?.default) {
      errors.push('scripts/media-manifest.json: missing og.default entry');
    } else {
      queueImageCheck({
        owner: 'manifest.og.default',
        url: manifest.og.default.localPath,
        width: manifest.og.default.width,
        height: manifest.og.default.height,
        expectedExt: 'jpeg',
      });
    }
  }

  // 4. Verify all queued images against disk with sharp + manifest coverage
  const diskMetadataCache = new Map();

  async function readDiskMetadata(url) {
    if (diskMetadataCache.has(url)) {
      return diskMetadataCache.get(url);
    }
    const normalizedRel = url.replace(/^\/+/, '');
    const filePath = path.join(PUBLIC_DIR, normalizedRel);
    if (!existsSync(filePath)) {
      const result = { exists: false, filePath };
      diskMetadataCache.set(url, result);
      return result;
    }
    const meta = await sharp(filePath).metadata();
    const result = {
      exists: true,
      filePath,
      width: meta.width,
      height: meta.height,
    };
    diskMetadataCache.set(url, result);
    return result;
  }

  for (const check of imageChecks) {
    const disk = await readDiskMetadata(check.url);
    if (!disk.exists) {
      errors.push(`${check.owner}: image file not found on disk (${check.url})`);
      continue;
    }

    if (disk.width !== check.width || disk.height !== check.height) {
      errors.push(
        `${check.owner} (${check.url}): dimension mismatch — declared ${check.width}x${check.height}, disk is ${disk.width}x${disk.height}`,
      );
    }

    if (manifest) {
      const manifestRecord = manifestIndex.get(check.url);
      if (!manifestRecord) {
        errors.push(
          `${check.owner} (${check.url}): missing from scripts/media-manifest.json (run "npm run media:optimize")`,
        );
      } else if (manifestRecord.width !== disk.width || manifestRecord.height !== disk.height) {
        errors.push(
          `${check.owner} (${check.url}): stale scripts/media-manifest.json dimensions — manifest has ${manifestRecord.width}x${manifestRecord.height}, disk is ${disk.width}x${disk.height}`,
        );
      }
    }
  }

  if (warnings.length > 0) {
    console.warn(`\nCatalog integrity check WARNINGS (${warnings.length}):`);
    for (const warning of warnings) {
      console.warn(`  - ${warning}`);
    }
  }

  if (errors.length > 0) {
    console.error(`\nCatalog integrity check FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const directFlowCount = launches.filter((launch) => launch?.fluxoDireto).length;
  console.log(
    `Catalog integrity check PASSED (${launches.length} launches, ${directFlowCount} direct-flow simulators, ${bairros.length} bairros, ${imageChecks.length} image references verified against disk and media-manifest.json).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Catalog integrity check crashed:', err);
    process.exit(1);
  });
}
