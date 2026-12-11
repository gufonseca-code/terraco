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
const SITE_URL = 'https://meuterraco.com.br';
const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const SITE_LOGO_URL = `${SITE_URL}/apple-touch-icon.png`;

function extractJsonLdGraph(html, routeLabel, errors) {
  const match = /<script\b[^>]*\bid=["']terraco-jsonld["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!match) {
    errors.push(`${routeLabel}: missing <script id="terraco-jsonld" type="application/ld+json">`);
    return null;
  }

  const openingTag = match[0].slice(0, match[0].indexOf('>') + 1);
  if (!/type=["']application\/ld\+json["']/i.test(openingTag)) {
    errors.push(`${routeLabel}: #terraco-jsonld script missing type="application/ld+json"`);
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(match[1]);
  } catch (err) {
    errors.push(`${routeLabel}: invalid JSON-LD payload (${err.message})`);
    return null;
  }

  if (payload?.['@context'] !== 'https://schema.org' || !Array.isArray(payload?.['@graph'])) {
    errors.push(
      `${routeLabel}: JSON-LD must define @context="https://schema.org" and @graph array`,
    );
    return null;
  }

  return payload['@graph'];
}

function verifySelfContainedJsonLdGraph(graph, routeLabel, errors) {
  const definedIds = new Set();
  const referencedIds = [];

  const visit = (value) => {
    if (Array.isArray(value)) {
      for (const item of value) {
        visit(item);
      }
      return;
    }
    if (!value || typeof value !== 'object') {
      return;
    }
    const keys = Object.keys(value);
    if (keys.length === 1 && keys[0] === '@id' && typeof value['@id'] === 'string') {
      referencedIds.push(value['@id']);
      return;
    }
    if (typeof value['@id'] === 'string' && keys.length > 1) {
      definedIds.add(value['@id']);
    }
    for (const child of Object.values(value)) {
      visit(child);
    }
  };

  visit(graph);

  for (const refId of referencedIds) {
    if (!definedIds.has(refId)) {
      errors.push(`${routeLabel}: JSON-LD @graph has unresolved @id reference "${refId}"`);
    }
  }
}

function verifyAbsoluteImageArray(images, label, errors) {
  if (!Array.isArray(images) || images.length === 0) {
    errors.push(`${label}: expected non-empty image URL array in JSON-LD`);
    return;
  }
  if (images.length > 12) {
    errors.push(`${label}: image array length (${images.length}) exceeds cap of 12`);
  }
  if (new Set(images).size !== images.length) {
    errors.push(`${label}: image array contains duplicate URLs`);
  }
  for (const url of images) {
    if (typeof url !== 'string' || !/^https:\/\//.test(url)) {
      errors.push(`${label}: invalid non-HTTPS image URL "${url}" in JSON-LD`);
      break;
    }
  }
}

function isValidFloorSize(floorSize) {
  if (!floorSize || floorSize['@type'] !== 'QuantitativeValue' || floorSize.unitCode !== 'MTK') {
    return false;
  }
  if (
    typeof floorSize.value === 'number' &&
    Number.isFinite(floorSize.value) &&
    floorSize.value > 0
  ) {
    return true;
  }
  return (
    typeof floorSize.minValue === 'number' &&
    Number.isFinite(floorSize.minValue) &&
    floorSize.minValue > 0 &&
    typeof floorSize.maxValue === 'number' &&
    Number.isFinite(floorSize.maxValue) &&
    floorSize.maxValue >= floorSize.minValue
  );
}

function isValidBedrooms(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0;
  }
  if (value && typeof value === 'object' && value['@type'] === 'QuantitativeValue') {
    return (
      typeof value.minValue === 'number' &&
      Number.isInteger(value.minValue) &&
      value.minValue >= 0 &&
      typeof value.maxValue === 'number' &&
      Number.isInteger(value.maxValue) &&
      value.maxValue >= value.minValue
    );
  }
  return false;
}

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

function hasElementId(html, id) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\bid=["']${escaped}["']`).test(html);
}

function containsValidFaqPageNode(node) {
  if (!node || typeof node !== 'object') {
    return false;
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsValidFaqPageNode(item));
  }
  const type = node['@type'];
  const isFaqPage = type === 'FAQPage' || (Array.isArray(type) && type.includes('FAQPage'));
  if (isFaqPage && Array.isArray(node.mainEntity) && node.mainEntity.length > 0) {
    return true;
  }
  return Object.values(node).some(
    (value) => value && typeof value === 'object' && containsValidFaqPageNode(value),
  );
}

function hasFaqPageJsonLd(html) {
  const scriptRegex =
    /<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(scriptRegex)) {
    const raw = match[1].trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (containsValidFaqPageNode(parsed)) {
        return true;
      }
    } catch {
      // Ignore malformed JSON-LD blocks here; other checks cover them
    }
  }
  return false;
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

export function extractStickyNavAnchors(html) {
  const navMatch = html.match(
    /<app-launch-section-nav\b[^>]*>([\s\S]*?)<\/app-launch-section-nav>/i,
  );
  if (!navMatch) {
    return null;
  }
  const anchors = [];
  for (const match of navMatch[1].matchAll(/<a\b[^>]*\bhref=["']#([^"']+)["'][^>]*>/gi)) {
    anchors.push(match[1]);
  }
  return anchors;
}

export function verifyLaunchFaqAndStickyNav(slug, html, expectedFaqs, errors) {
  if (Array.isArray(expectedFaqs) && expectedFaqs.length > 0) {
    if (!hasElementId(html, 'perguntas-frequentes')) {
      errors.push(`/lancamentos/${slug}: missing FAQ section target id="perguntas-frequentes"`);
    }
    if (/<[^>]*id="perguntas-frequentes"[^>]*aria-hidden="true"/i.test(html)) {
      errors.push(
        `/lancamentos/${slug}: id="perguntas-frequentes" is hidden with aria-hidden="true"`,
      );
    }
    if (!hasFaqPageJsonLd(html)) {
      errors.push(`/lancamentos/${slug}: missing valid FAQPage JSON-LD node in prerendered HTML`);
    }
  }

  const stickyNavAnchors = extractStickyNavAnchors(html);
  if (!stickyNavAnchors || stickyNavAnchors.length === 0) {
    errors.push(
      `/lancamentos/${slug}: missing <app-launch-section-nav> anchor links in prerendered HTML`,
    );
  } else {
    for (const anchorId of stickyNavAnchors) {
      if (!hasElementId(html, anchorId)) {
        errors.push(
          `/lancamentos/${slug}: sticky navigation link href="#${anchorId}" has no matching id="${anchorId}" target in prerendered HTML`,
        );
      }
    }
  }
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

    const homeGraph = extractJsonLdGraph(homeHtml, 'Home (/)', errors);
    if (homeGraph) {
      verifySelfContainedJsonLdGraph(homeGraph, 'Home (/)', errors);
      const agent = homeGraph.find((node) => node?.['@type'] === 'RealEstateAgent');
      const website = homeGraph.find((node) => node?.['@type'] === 'WebSite');

      if (!agent) {
        errors.push('Home (/): JSON-LD missing RealEstateAgent node');
      } else {
        if (agent['@id'] !== ORGANIZATION_ID) {
          errors.push(`Home (/): RealEstateAgent @id must be ${ORGANIZATION_ID}`);
        }
        if (agent.logo !== SITE_LOGO_URL) {
          errors.push(`Home (/): RealEstateAgent logo must be ${SITE_LOGO_URL}`);
        }
        if (typeof agent.telephone !== 'string' || !/^\+\d{10,15}$/.test(agent.telephone)) {
          errors.push('Home (/): RealEstateAgent missing valid E.164 telephone');
        }
        if (agent.contactPoint?.['@type'] !== 'ContactPoint') {
          errors.push('Home (/): RealEstateAgent missing ContactPoint');
        }
      }

      if (!website) {
        errors.push('Home (/): JSON-LD missing WebSite node');
      } else {
        if (website['@id'] !== WEBSITE_ID) {
          errors.push(`Home (/): WebSite @id must be ${WEBSITE_ID}`);
        }
        if (website.publisher?.['@id'] !== ORGANIZATION_ID) {
          errors.push(`Home (/): WebSite publisher must reference ${ORGANIZATION_ID}`);
        }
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

    verifyLaunchFaqAndStickyNav(launch.slug, html, launch.faqs, errors);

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
      }
    }

    const launchRouteLabel = `/lancamentos/${launch.slug}`;
    const launchGraph = extractJsonLdGraph(html, launchRouteLabel, errors);
    if (launchGraph) {
      verifySelfContainedJsonLdGraph(launchGraph, launchRouteLabel, errors);
      const listing = launchGraph.find((node) => node?.['@type'] === 'RealEstateListing');
      const breadcrumb = launchGraph.find((node) => node?.['@type'] === 'BreadcrumbList');

      if (!breadcrumb) {
        errors.push(`${launchRouteLabel}: JSON-LD missing BreadcrumbList node`);
      }
      if (!listing) {
        errors.push(`${launchRouteLabel}: JSON-LD missing RealEstateListing node`);
      } else {
        if (listing.provider?.['@id'] !== ORGANIZATION_ID) {
          errors.push(
            `${launchRouteLabel}: RealEstateListing provider must reference ${ORGANIZATION_ID}`,
          );
        }
        if (
          typeof listing.dateModified !== 'string' ||
          Number.isNaN(Date.parse(listing.dateModified))
        ) {
          errors.push(`${launchRouteLabel}: RealEstateListing missing valid ISO dateModified`);
        }
        if (listing.datePosted !== undefined && listing.datePosted === listing.dateModified) {
          errors.push(
            `${launchRouteLabel}: RealEstateListing must not duplicate dateModified into datePosted`,
          );
        }
        verifyAbsoluteImageArray(listing.image, `${launchRouteLabel} RealEstateListing`, errors);

        const complex = listing.mainEntity;
        if (complex?.['@type'] !== 'ApartmentComplex') {
          errors.push(`${launchRouteLabel}: RealEstateListing missing ApartmentComplex mainEntity`);
        } else {
          verifyAbsoluteImageArray(complex.image, `${launchRouteLabel} ApartmentComplex`, errors);
          if (complex.floorSize !== undefined) {
            errors.push(
              `${launchRouteLabel}: ApartmentComplex must not emit floorSize directly (place floorSize on FloorPlan nodes)`,
            );
          }
          const floorPlans = Array.isArray(complex.accommodationFloorPlan)
            ? complex.accommodationFloorPlan
            : [];
          if (floorPlans.length === 0) {
            errors.push(
              `${launchRouteLabel}: ApartmentComplex missing accommodationFloorPlan FloorPlan nodes`,
            );
          } else {
            for (const plan of floorPlans) {
              if (plan?.['@type'] !== 'FloorPlan' || !isValidFloorSize(plan.floorSize)) {
                errors.push(
                  `${launchRouteLabel}: accommodationFloorPlan contains FloorPlan missing valid MTK QuantitativeValue floorSize`,
                );
                break;
              }
            }
          }
          if (!isValidBedrooms(complex.numberOfBedrooms)) {
            errors.push(`${launchRouteLabel}: ApartmentComplex missing valid numberOfBedrooms`);
          }
        }
      }
    }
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
    const bairrosGraph = extractJsonLdGraph(bairrosHtml, '/bairros', errors);
    if (bairrosGraph) {
      verifySelfContainedJsonLdGraph(bairrosGraph, '/bairros', errors);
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

    const bairroRouteLabel = `/bairros/${bairro.slug}`;
    const bairroGraph = extractJsonLdGraph(html, bairroRouteLabel, errors);
    if (bairroGraph) {
      verifySelfContainedJsonLdGraph(bairroGraph, bairroRouteLabel, errors);
      const expectedPageUrl = `${SITE_URL}${bairroRouteLabel}`;
      const webPage = bairroGraph.find((node) => node?.['@type'] === 'WebPage');
      const place = bairroGraph.find((node) => node?.['@type'] === 'Place');
      const breadcrumb = bairroGraph.find((node) => node?.['@type'] === 'BreadcrumbList');
      const faq = bairroGraph.find((node) => node?.['@type'] === 'FAQPage');
      const itemList = bairroGraph.find((node) => node?.['@type'] === 'ItemList');

      if (!webPage) {
        errors.push(`${bairroRouteLabel}: JSON-LD missing WebPage node`);
      } else {
        if (webPage['@id'] !== `${expectedPageUrl}#webpage`) {
          errors.push(`${bairroRouteLabel}: WebPage @id must be ${expectedPageUrl}#webpage`);
        }
        if (webPage.isPartOf?.['@id'] !== WEBSITE_ID) {
          errors.push(`${bairroRouteLabel}: WebPage isPartOf must reference ${WEBSITE_ID}`);
        }
        if (
          typeof webPage.dateModified !== 'string' ||
          Number.isNaN(Date.parse(webPage.dateModified))
        ) {
          errors.push(`${bairroRouteLabel}: WebPage missing valid ISO dateModified`);
        }
      }

      if (!place) {
        errors.push(`${bairroRouteLabel}: JSON-LD missing Place node`);
      } else {
        if (place['@id'] !== `${expectedPageUrl}#place`) {
          errors.push(`${bairroRouteLabel}: Place @id must be ${expectedPageUrl}#place`);
        }
        if (place.address?.['@type'] !== 'PostalAddress') {
          errors.push(`${bairroRouteLabel}: Place missing PostalAddress`);
        }
        if (!place.containedInPlace) {
          errors.push(`${bairroRouteLabel}: Place missing containedInPlace`);
        }
        if (
          bairro.media?.url &&
          (typeof place.image !== 'string' || !/^https:\/\//.test(place.image))
        ) {
          errors.push(`${bairroRouteLabel}: Place missing valid HTTPS image from bairro.media`);
        }
      }

      if (!breadcrumb) {
        errors.push(`${bairroRouteLabel}: JSON-LD missing BreadcrumbList node`);
      }
      if (!faq) {
        errors.push(`${bairroRouteLabel}: JSON-LD missing FAQPage node`);
      }

      if (itemList) {
        const listItems = Array.isArray(itemList.itemListElement) ? itemList.itemListElement : [];
        for (const entry of listItems) {
          if (entry?.item?.provider?.['@id'] !== ORGANIZATION_ID) {
            errors.push(
              `${bairroRouteLabel}: ItemList listing provider must reference ${ORGANIZATION_ID}`,
            );
            break;
          }
        }
      }
    }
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

    const legalGraph = extractJsonLdGraph(html, route, errors);
    if (legalGraph) {
      verifySelfContainedJsonLdGraph(legalGraph, route, errors);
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
