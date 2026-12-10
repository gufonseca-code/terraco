#!/usr/bin/env node
/**
 * Verifies prerendered HTML output in `apps/web-seo/dist/web-seo/browser/` for
 * all static prerendered routes (`/`, `/bairros`, `/privacidade`, `/termos`),
 * all published `/lancamentos/:slug` routes, and all published `/bairros/:slug`
 * routes. (`/lancamentos` uses dynamic SSR via `RenderMode.Server`.)
 *
 * Ensures incremental hydration renders full semantic content in initial SSR/SSG
 * HTML (featured launches, guided discovery, trust concierge,
 * neighborhood guides, floor plans, simulator, legal documents, anchor targets,
 * and internal links) without `aria-hidden="true"` section placeholders or
 * `visibility: hidden` headings.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadBairros, loadLancamentos } from './catalog-loader.mjs';
import { ROOT_DIR } from './lib/script-utils.mjs';
import { verifyCspScriptHashes } from './sync-csp-hashes.mjs';

const BROWSER_DIST_DIR = path.join(ROOT_DIR, 'apps/web-seo/dist/web-seo/browser');

function slugify(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function htmlContainsText(html, text) {
  return html.includes(text) || html.includes(escapeHtml(text));
}

function hasHref(html, targetPath) {
  const escaped = targetPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`href=["']${escaped}(?:[?#][^"']*)?["']`).test(html);
}

export function extractMainHtml(html) {
  const match = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  return match ? match[1] : null;
}

function extractElementHtml(html, tagName) {
  const match = html.match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  return match ? match[1] : null;
}

function extractSectionById(html, id) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = html.match(
    new RegExp(`<section\\b[^>]*\\bid=["']${escapedId}["'][^>]*>([\\s\\S]*?)<\\/section>`, 'i'),
  );
  return match ? match[1] : null;
}

function hasAnchorWithHrefAndText(html, targetPath, expectedText) {
  const escapedPath = targetPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const anchorRegex = new RegExp(
    `<a\\b[^>]*href=["']${escapedPath}(?:[?#][^"']*)?["'][^>]*>([\\s\\S]*?)<\\/a>`,
    'gi',
  );
  for (const match of html.matchAll(anchorRegex)) {
    const anchorText = match[1]
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (htmlContainsText(anchorText, expectedText)) {
      return true;
    }
  }
  return false;
}

function findMatchingBairroGuide(launch, bairros) {
  const byMatchList = bairros.find(
    (guide) => Array.isArray(guide.matchBairros) && guide.matchBairros.includes(launch.bairro),
  );
  if (byMatchList) {
    return byMatchList;
  }
  const fallbackSlug = slugify(launch.bairro);
  return bairros.find((guide) => guide.slug === fallbackSlug) ?? null;
}

export function verifyLaunchDetailHtml(launch, html, launches, bairros) {
  const errors = [];
  let verifiedFloorPlans = 0;

  const mainHtml = extractMainHtml(html);
  if (!mainHtml) {
    errors.push(`/lancamentos/${launch.slug}: missing <main> landmark in prerendered HTML`);
    return { errors, verifiedFloorPlans };
  }

  const requiredTags = ['<app-launch-floor-plans'];
  const isPriced = typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0;
  if (isPriced) {
    requiredTags.push('<app-launch-simulator');
  }

  for (const tag of requiredTags) {
    if (!mainHtml.includes(tag)) {
      errors.push(
        `/lancamentos/${launch.slug}: missing component ${tag}> in prerendered <main> HTML`,
      );
    }
  }

  if (!mainHtml.includes('id="plantas"')) {
    errors.push(`/lancamentos/${launch.slug}: missing anchor target id="plantas" in <main>`);
  }
  if (/<[^>]*id="plantas"[^>]*aria-hidden="true"/i.test(mainHtml)) {
    errors.push(`/lancamentos/${launch.slug}: id="plantas" is hidden with aria-hidden="true"`);
  }
  if (isPriced) {
    if (!mainHtml.includes('id="simulador"')) {
      errors.push(`/lancamentos/${launch.slug}: missing anchor target id="simulador" in <main>`);
    }
    if (/<[^>]*id="simulador"[^>]*aria-hidden="true"/i.test(mainHtml)) {
      errors.push(`/lancamentos/${launch.slug}: id="simulador" is hidden with aria-hidden="true"`);
    }
  }
  if (/<section\b[^>]*aria-hidden="true"/i.test(mainHtml)) {
    errors.push(`/lancamentos/${launch.slug}: found aria-hidden="true" <section> placeholder`);
  }

  const matchingBairro = findMatchingBairroGuide(launch, bairros);
  const bairroHref = matchingBairro
    ? `/bairros/${matchingBairro.slug}`
    : `/bairros/${slugify(launch.bairro)}`;

  if (matchingBairro) {
    const heroHeaderHtml = extractElementHtml(mainHtml, 'app-launch-hero-header');
    if (!heroHeaderHtml || !hasHref(heroHeaderHtml, bairroHref)) {
      errors.push(
        `/lancamentos/${launch.slug}: missing hero neighborhood link href="${bairroHref}" inside <main>`,
      );
    }
  }

  const peerLaunches = launches.filter((other) => other.slug !== launch.slug);
  if (peerLaunches.length > 0) {
    const peerSectionHtml = extractSectionById(mainHtml, 'outros-lancamentos');
    if (!peerSectionHtml) {
      errors.push(
        `/lancamentos/${launch.slug}: missing peer launches section id="outros-lancamentos" inside <main>`,
      );
    } else {
      if (
        matchingBairro &&
        !hasAnchorWithHrefAndText(peerSectionHtml, bairroHref, 'Guia do bairro')
      ) {
        errors.push(
          `/lancamentos/${launch.slug}: missing "Guia do bairro" link href="${bairroHref}" inside #outros-lancamentos`,
        );
      }
      for (const peer of peerLaunches) {
        const peerHref = `/lancamentos/${peer.slug}`;
        if (!hasHref(peerSectionHtml, peerHref)) {
          errors.push(
            `/lancamentos/${launch.slug}: missing peer launch link href="${peerHref}" inside #outros-lancamentos`,
          );
        }
      }
    }
  }

  const plantas = Array.isArray(launch.plantas) ? launch.plantas : [];
  for (const planta of plantas) {
    if (!htmlContainsText(mainHtml, planta.titulo)) {
      errors.push(
        `/lancamentos/${launch.slug}: missing floor plan "${planta.titulo}" in prerendered <main> HTML`,
      );
    } else {
      verifiedFloorPlans += 1;
    }
  }

  return { errors, verifiedFloorPlans };
}

export function verifyBairroDetailHtml(bairro, html, bairros) {
  const errors = [];

  const mainHtml = extractMainHtml(html);
  if (!mainHtml) {
    errors.push(`/bairros/${bairro.slug}: missing <main> landmark in prerendered HTML`);
    return errors;
  }

  if (/<section\b[^>]*aria-hidden="true"/i.test(mainHtml)) {
    errors.push(`/bairros/${bairro.slug}: found aria-hidden="true" <section> placeholder`);
  }

  const requiredIds = [
    'id="bairro-heading"',
    'id="bairro-guia-heading"',
    'id="bairro-lancamentos"',
  ];
  for (const idAttr of requiredIds) {
    if (!mainHtml.includes(idAttr)) {
      errors.push(`/bairros/${bairro.slug}: missing target ${idAttr} in prerendered <main> HTML`);
    }
  }

  if (!htmlContainsText(mainHtml, bairro.nome)) {
    errors.push(
      `/bairros/${bairro.slug}: missing neighborhood name "${bairro.nome}" in prerendered <main> HTML`,
    );
  }

  const peerBairros = bairros.filter((other) => other.slug !== bairro.slug);
  if (peerBairros.length > 0) {
    const headingIndex = mainHtml.indexOf('id="outros-bairros-heading"');
    if (headingIndex === -1) {
      errors.push(
        `/bairros/${bairro.slug}: missing peer neighborhoods heading id="outros-bairros-heading" inside <main>`,
      );
    } else {
      const peerBairrosRegion = mainHtml.slice(headingIndex);
      for (const peer of peerBairros) {
        const peerHref = `/bairros/${peer.slug}`;
        if (!hasHref(peerBairrosRegion, peerHref)) {
          errors.push(
            `/bairros/${bairro.slug}: missing peer neighborhood chip link href="${peerHref}" under #outros-bairros-heading inside <main>`,
          );
        }
      }
    }
  }

  return errors;
}

async function readPrerenderedRoute(relativePath, errors) {
  const fullPath = path.join(BROWSER_DIST_DIR, relativePath);
  try {
    const content = await readFile(fullPath, 'utf8');
    if (!content.trim()) {
      errors.push(`Prerendered file is empty: ${relativePath}`);
      return null;
    }
    return content;
  } catch {
    errors.push(`Missing prerendered route file: ${relativePath}`);
    return null;
  }
}

export async function main() {
  const errors = [];
  const [rawLaunches, rawBairros] = await Promise.all([loadLancamentos(), loadBairros()]);
  const launches = rawLaunches.filter((item) => item.published !== false);
  const bairros = rawBairros.filter((item) => item.published !== false);

  // 1. Verify homepage `/`
  const homeHtml = await readPrerenderedRoute('index.html', errors);
  if (homeHtml) {
    const requiredComponents = [
      '<app-featured-launches',
      '<app-guided-discovery',
      '<app-trust-concierge',
    ];
    for (const tag of requiredComponents) {
      if (!homeHtml.includes(tag)) {
        errors.push(`Home (/): missing component ${tag}> in prerendered HTML`);
      }
    }

    const forbiddenPatterns = [
      {
        label: 'aria-hidden="true" <section> placeholder',
        regex: /<section\b[^>]*aria-hidden="true"/i,
      },
      {
        label: 'visibility: hidden heading',
        regex: /<h[1-6]\b[^>]*visibility:\s*hidden/i,
      },
      {
        label: 'legacy placeholder section ID',
        regex: /id="(?:featured-launches|guided-discovery|trust-concierge)-placeholder"/i,
      },
    ];
    for (const { label, regex } of forbiddenPatterns) {
      if (regex.test(homeHtml)) {
        errors.push(`Home (/): found forbidden ${label} in prerendered HTML`);
      }
    }

    const requiredHomeAnchors = ['id="lancamentos-selecionados"', 'id="descoberta-guiada"'];
    for (const anchor of requiredHomeAnchors) {
      if (!homeHtml.includes(anchor)) {
        errors.push(`Home (/): missing anchor target ${anchor}`);
      }
    }

    const requiredHomeLinks = [
      '/lancamentos',
      '/bairros',
      ...launches.map((launch) => `/lancamentos/${launch.slug}`),
    ];
    for (const link of requiredHomeLinks) {
      if (!hasHref(homeHtml, link)) {
        errors.push(`Home (/): missing internal link href="${link}"`);
      }
    }

    const heroLeadImgMatch = homeHtml.match(
      /<img\b[^>]*data-testid="hero-lead-cover-image"[^>]*>/i,
    );
    if (!heroLeadImgMatch) {
      errors.push('Home (/): missing data-testid="hero-lead-cover-image" in prerendered HTML');
    } else {
      const heroLeadImgTag = heroLeadImgMatch[0];
      if (!heroLeadImgTag.includes('loading="eager"')) {
        errors.push('Home (/): hero-lead-cover-image must render with loading="eager"');
      }
      if (!heroLeadImgTag.includes('fetchpriority="high"')) {
        errors.push('Home (/): hero-lead-cover-image must render with fetchpriority="high"');
      }
    }

    const homeImagePreloads =
      homeHtml.match(
        /<link\b[^>]*rel="preload"[^>]*as="image"[^>]*>|<link\b[^>]*as="image"[^>]*rel="preload"[^>]*>/gi,
      ) ?? [];
    if (homeImagePreloads.length > 1) {
      errors.push(
        `Home (/): expected at most 1 image preload link, found ${homeImagePreloads.length}`,
      );
    }
  }

  // 2. Verify all `/lancamentos/:slug` routes
  let totalVerifiedFloorPlans = 0;

  for (const launch of launches) {
    const routeRelPath = path.join('lancamentos', launch.slug, 'index.html');
    const html = await readPrerenderedRoute(routeRelPath, errors);
    if (!html) continue;

    const result = verifyLaunchDetailHtml(launch, html, launches, bairros);
    errors.push(...result.errors);
    totalVerifiedFloorPlans += result.verifiedFloorPlans;
  }

  const expectedFloorPlans = launches.reduce(
    (sum, launch) => sum + (Array.isArray(launch.plantas) ? launch.plantas.length : 0),
    0,
  );

  if (totalVerifiedFloorPlans !== expectedFloorPlans) {
    errors.push(
      `Expected ${expectedFloorPlans} floor plans across ${launches.length} launch routes, verified ${totalVerifiedFloorPlans}`,
    );
  }

  // 3. Verify `/bairros` (`/lancamentos` is dynamically rendered via RenderMode.Server)
  const bairrosHtml = await readPrerenderedRoute('bairros/index.html', errors);
  if (bairrosHtml) {
    if (!bairrosHtml.includes('id="bairros-heading"')) {
      errors.push('/bairros: missing heading target id="bairros-heading"');
    }
    const articleBlocks = bairrosHtml.match(/<article\b[^>]*>[\s\S]*?<\/article>/gi) ?? [];
    for (const bairro of bairros) {
      const bairroHref = `/bairros/${bairro.slug}`;
      if (!hasHref(bairrosHtml, bairroHref)) {
        errors.push(`/bairros: missing neighborhood link href="${bairroHref}"`);
      }

      const cardArticle = articleBlocks.find((article) => hasHref(article, bairroHref));
      if (!cardArticle) {
        errors.push(`/bairros: missing neighborhood card <article> for "${bairro.slug}"`);
        continue;
      }

      const expectedAlt =
        typeof bairro.media?.alt === 'string' && bairro.media.alt.trim().length > 0
          ? bairro.media.alt.trim()
          : bairro.nome;
      const imgTags = cardArticle.match(/<img\b[^>]*>/gi) ?? [];
      if (bairro.media?.url) {
        if (imgTags.length === 0) {
          errors.push(`/bairros: missing card <img> for neighborhood "${bairro.slug}"`);
        } else {
          for (const imgTag of imgTags) {
            const altMatch = imgTag.match(/\balt=(["'])([\s\S]*?)\1/i);
            const rawAlt = altMatch?.[2]?.trim() ?? '';
            if (!rawAlt) {
              errors.push(
                `/bairros: neighborhood "${bairro.slug}" card <img> has missing or empty alt attribute`,
              );
            } else if (rawAlt !== expectedAlt && rawAlt !== escapeHtml(expectedAlt)) {
              errors.push(
                `/bairros: neighborhood "${bairro.slug}" card <img> alt="${rawAlt}" does not match expected "${expectedAlt}"`,
              );
            }
          }
        }
      }
    }
  }

  // 4. Verify all `/bairros/:slug` routes
  for (const bairro of bairros) {
    const routeRelPath = path.join('bairros', bairro.slug, 'index.html');
    const html = await readPrerenderedRoute(routeRelPath, errors);
    if (!html) continue;

    errors.push(...verifyBairroDetailHtml(bairro, html, bairros));
  }

  // 5. Verify `/privacidade` and `/termos`
  const legalRoutes = [
    { route: '/privacidade', file: 'privacidade/index.html', heading: 'Política de Privacidade' },
    { route: '/termos', file: 'termos/index.html', heading: 'Termos de Uso' },
  ];

  for (const { route, file, heading } of legalRoutes) {
    const html = await readPrerenderedRoute(file, errors);
    if (!html) continue;

    if (!htmlContainsText(html, heading)) {
      errors.push(`${route}: missing heading "${heading}" in prerendered HTML`);
    }

    const leafSections =
      html.match(/<section\b[^>]*>(?:(?!<section\b)[\s\S])*?<\/section>/gi) ?? [];
    if (leafSections.length === 0) {
      errors.push(`${route}: missing content <section> elements in prerendered HTML`);
    } else {
      for (const sectionHtml of leafSections) {
        const textContent = sectionHtml
          .replace(/<!--[\s\S]*?-->/g, '')
          .replace(/<[^>]+>/g, '')
          .trim();
        if (!textContent || !sectionHtml.includes('<h2') || !sectionHtml.includes('<p')) {
          errors.push(`${route}: found empty or incomplete <section> in prerendered HTML`);
          break;
        }
      }
    }
  }

  const cspCheck = await verifyCspScriptHashes();
  errors.push(...cspCheck.errors);

  if (errors.length > 0) {
    console.error('Prerender HTML verification FAILED:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const staticRouteCount = 2 + legalRoutes.length;
  const totalVerifiedRoutes = staticRouteCount + launches.length + bairros.length;
  console.log(
    `Prerender HTML verification PASSED: ${totalVerifiedRoutes} routes (${staticRouteCount} static, ${launches.length} launch routes with ${totalVerifiedFloorPlans} floor plans, ${bairros.length} neighborhood routes) verified.`,
  );
}

const isMainModule =
  typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main().catch((err) => {
    console.error('Prerender HTML verification errored:', err);
    process.exit(1);
  });
}
