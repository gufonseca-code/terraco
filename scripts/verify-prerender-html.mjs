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
import { loadCatalog } from './catalog-loader.mjs';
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

function getMetaContent(html, attrName, attrValue) {
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const targetAttrRegex = new RegExp(
    `\\b${attrName}=["']${attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`,
    'i',
  );
  for (const tag of metaTags) {
    if (!targetAttrRegex.test(tag)) {
      continue;
    }
    const contentMatch = tag.match(/\bcontent=(?:"([^"]*)"|'([^']*)')/i);
    if (contentMatch) {
      return (contentMatch[1] ?? contentMatch[2] ?? '').trim();
    }
  }
  return null;
}

function verifyDetailSocialMeta(html, routeLabel, errors) {
  const ogImage = getMetaContent(html, 'property', 'og:image');
  if (!ogImage) {
    errors.push(`${routeLabel}: missing meta property="og:image"`);
  } else if (!/^https:\/\/.+\.jpg$/i.test(ogImage) || /\.webp(?:[?#]|$)/i.test(ogImage)) {
    errors.push(`${routeLabel}: expected absolute .jpg og:image, got "${ogImage}"`);
  }

  const twitterImage = getMetaContent(html, 'name', 'twitter:image');
  if (!twitterImage) {
    errors.push(`${routeLabel}: missing meta name="twitter:image"`);
  } else if (!/^https:\/\/.+\.jpg$/i.test(twitterImage) || /\.webp(?:[?#]|$)/i.test(twitterImage)) {
    errors.push(`${routeLabel}: expected absolute .jpg twitter:image, got "${twitterImage}"`);
  } else if (ogImage && twitterImage !== ogImage) {
    errors.push(
      `${routeLabel}: twitter:image ("${twitterImage}") does not match og:image ("${ogImage}")`,
    );
  }

  const ogImageWidth = getMetaContent(html, 'property', 'og:image:width');
  if (ogImageWidth !== '1200') {
    errors.push(`${routeLabel}: expected og:image:width="1200", got "${ogImageWidth ?? ''}"`);
  }

  const ogImageHeight = getMetaContent(html, 'property', 'og:image:height');
  if (ogImageHeight !== '630') {
    errors.push(`${routeLabel}: expected og:image:height="630", got "${ogImageHeight ?? ''}"`);
  }

  const ogImageType = getMetaContent(html, 'property', 'og:image:type');
  if (ogImageType !== 'image/jpeg') {
    errors.push(`${routeLabel}: expected og:image:type="image/jpeg", got "${ogImageType ?? ''}"`);
  }

  const twitterImageAlt = getMetaContent(html, 'name', 'twitter:image:alt');
  if (!twitterImageAlt) {
    errors.push(`${routeLabel}: missing or empty meta name="twitter:image:alt"`);
  }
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

async function main() {
  const errors = [];
  const { launches: rawLaunches, bairros: rawBairros } = await loadCatalog();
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
  }

  // 2. Verify all `/lancamentos/:slug` routes
  let totalVerifiedFloorPlans = 0;

  for (const launch of launches) {
    const routeRelPath = path.join('lancamentos', launch.slug, 'index.html');
    const html = await readPrerenderedRoute(routeRelPath, errors);
    if (!html) continue;

    verifyDetailSocialMeta(html, `/lancamentos/${launch.slug}`, errors);

    const requiredTags = ['<app-launch-floor-plans'];
    const isPriced = typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0;
    if (isPriced) {
      requiredTags.push('<app-launch-simulator');
    }

    for (const tag of requiredTags) {
      if (!html.includes(tag)) {
        errors.push(`/lancamentos/${launch.slug}: missing component ${tag}> in prerendered HTML`);
      }
    }

    if (!html.includes('id="plantas"')) {
      errors.push(`/lancamentos/${launch.slug}: missing anchor target id="plantas"`);
    }
    if (/<[^>]*id="plantas"[^>]*aria-hidden="true"/i.test(html)) {
      errors.push(`/lancamentos/${launch.slug}: id="plantas" is hidden with aria-hidden="true"`);
    }
    if (isPriced) {
      if (!html.includes('id="simulador"')) {
        errors.push(`/lancamentos/${launch.slug}: missing anchor target id="simulador"`);
      }
      if (/<[^>]*id="simulador"[^>]*aria-hidden="true"/i.test(html)) {
        errors.push(
          `/lancamentos/${launch.slug}: id="simulador" is hidden with aria-hidden="true"`,
        );
      }
    }
    if (/<section\b[^>]*aria-hidden="true"/i.test(html)) {
      errors.push(`/lancamentos/${launch.slug}: found aria-hidden="true" <section> placeholder`);
    }

    const bairroSlug = slugify(launch.bairro);
    const bairroHref = `/bairros/${bairroSlug}`;
    if (!hasHref(html, bairroHref)) {
      errors.push(`/lancamentos/${launch.slug}: missing neighborhood link href="${bairroHref}"`);
    }

    const peerLaunches = launches.filter((other) => other.slug !== launch.slug);
    if (peerLaunches.length > 0) {
      if (!html.includes('id="outros-lancamentos"')) {
        errors.push(
          `/lancamentos/${launch.slug}: missing peer launches section id="outros-lancamentos"`,
        );
      }
      for (const peer of peerLaunches) {
        const peerHref = `/lancamentos/${peer.slug}`;
        if (!hasHref(html, peerHref)) {
          errors.push(`/lancamentos/${launch.slug}: missing peer launch link href="${peerHref}"`);
        }
      }
    }

    const plantas = Array.isArray(launch.plantas) ? launch.plantas : [];
    for (const planta of plantas) {
      if (!htmlContainsText(html, planta.titulo)) {
        errors.push(
          `/lancamentos/${launch.slug}: missing floor plan "${planta.titulo}" in prerendered HTML`,
        );
      } else {
        totalVerifiedFloorPlans += 1;
      }
    }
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
    for (const bairro of bairros) {
      const bairroHref = `/bairros/${bairro.slug}`;
      if (!hasHref(bairrosHtml, bairroHref)) {
        errors.push(`/bairros: missing neighborhood link href="${bairroHref}"`);
      }
    }
  }

  // 4. Verify all `/bairros/:slug` routes
  for (const bairro of bairros) {
    const routeRelPath = path.join('bairros', bairro.slug, 'index.html');
    const html = await readPrerenderedRoute(routeRelPath, errors);
    if (!html) continue;

    verifyDetailSocialMeta(html, `/bairros/${bairro.slug}`, errors);

    if (/<section\b[^>]*aria-hidden="true"/i.test(html)) {
      errors.push(`/bairros/${bairro.slug}: found aria-hidden="true" <section> placeholder`);
    }

    const requiredIds = [
      'id="bairro-heading"',
      'id="bairro-guia-heading"',
      'id="bairro-lancamentos"',
    ];
    for (const idAttr of requiredIds) {
      if (!html.includes(idAttr)) {
        errors.push(`/bairros/${bairro.slug}: missing target ${idAttr} in prerendered HTML`);
      }
    }

    if (!htmlContainsText(html, bairro.nome)) {
      errors.push(
        `/bairros/${bairro.slug}: missing neighborhood name "${bairro.nome}" in prerendered HTML`,
      );
    }

    const peerBairros = bairros.filter((other) => other.slug !== bairro.slug);
    if (peerBairros.length > 0) {
      if (!html.includes('id="outros-bairros-heading"')) {
        errors.push(
          `/bairros/${bairro.slug}: missing peer neighborhoods heading id="outros-bairros-heading"`,
        );
      }
      for (const peer of peerBairros) {
        const peerHref = `/bairros/${peer.slug}`;
        if (!hasHref(html, peerHref)) {
          errors.push(`/bairros/${bairro.slug}: missing peer neighborhood link href="${peerHref}"`);
        }
      }
    }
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

main().catch((err) => {
  console.error('Prerender HTML verification errored:', err);
  process.exit(1);
});
