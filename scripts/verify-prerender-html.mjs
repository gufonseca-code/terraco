#!/usr/bin/env node
/**
 * Verifies prerendered HTML output in `apps/web-seo/dist/web-seo/browser/` for
 * `/`, all `/lancamentos/:slug`, and all `/bairros/:slug` routes.
 *
 * Ensures incremental hydration renders full semantic content in initial SSR/SSG
 * HTML (featured launches, guided discovery, trust concierge, next journey,
 * floor plans, simulator, anchor targets, and internal links) without
 * `aria-hidden="true"` section placeholders or `visibility: hidden` headings.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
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
  const [launches, bairros] = await Promise.all([loadLancamentos(), loadBairros()]);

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

  // 3. Verify all `/bairros/:slug` routes
  for (const bairro of bairros) {
    const routeRelPath = path.join('bairros', bairro.slug, 'index.html');
    const html = await readPrerenderedRoute(routeRelPath, errors);
    if (!html) continue;

    if (/<section\b[^>]*aria-hidden="true"/i.test(html)) {
      errors.push(`/bairros/${bairro.slug}: found aria-hidden="true" <section> placeholder`);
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

  const cspCheck = await verifyCspScriptHashes();
  errors.push(...cspCheck.errors);

  if (errors.length > 0) {
    console.error('Prerender HTML verification FAILED:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Prerender HTML verification PASSED: /, ${launches.length} launch routes (${totalVerifiedFloorPlans} floor plans), and ${bairros.length} bairro routes verified.`,
  );
}

main().catch((err) => {
  console.error('Prerender HTML verification errored:', err);
  process.exit(1);
});
