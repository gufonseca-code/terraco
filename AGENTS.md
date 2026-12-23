# AGENTS.md — Local Verification & CI Parity Guide

This file is the canonical local verification guide for contributors and coding agents working on `terraco`. Every command below runs from the **monorepo root** and mirrors `.github/workflows/e2e.yml`.

Production deploys `apps/web-seo` as a static prerendered site to **Cloudflare Workers** (`Workers Builds: terraco`) using `apps/web-seo/wrangler.jsonc` and `apps/web-seo/public/_headers`.

For Angular architecture rules, SSR/prerender/zoneless conventions, and design-system guardrails, see [`GEMINI.md`](./GEMINI.md).

## Prerequisites

- **Node.js `24.x`** (pinned in `.nvmrc`, `package.json`, and `apps/web-seo/package.json`).
- **Clean dependency install** (matches CI):

```bash
npm ci && npm --prefix apps/web-seo ci
```

## Blocking CI Checks (`.github/workflows/e2e.yml`)

Run these checks locally before opening or updating a pull request.

### 1. Lint, Format, Parity & Typecheck (`lint` job)

```bash
# ESLint (repository root & Angular app, zero warnings enforced)
npm run lint

# Prettier formatting check (auto-fix with `npm run format`)
npm run format:check

# Design tokens parity & styling guardrails (regenerate `branding/tokens.css` and `apps/web-seo/src/theme.generated.css` from `branding/tokens.json` with `npm run build:tokens`)
npm run check-tokens

# TypeScript typecheck (Angular app, unit test specs, and root tools/E2E)
npm run typecheck
```

**Pre-commit hook (`.husky/pre-commit`):** On commit, `lint-staged` (`lint-staged.config.mjs`) runs root ESLint (`--max-warnings=0` on `playwright.config.ts`, `e2e/**/*.ts`, `scripts/**/*.{ts,mjs}`, and `*.config.mjs`), Angular/web-seo ESLint (`--max-warnings=0` on `apps/web-seo/src/**/*.{ts,html}` and `apps/web-seo/**/*.mjs`), design-token parity and override checks (`npm run check-tokens` on staged design-token, stylesheet, UI, and token-script files), and repository-wide Prettier (`--check --ignore-unknown --ignore-path .prettierignore`) on all staged files. To run the staged checks manually before committing:

```bash
npx --no-install lint-staged
```

### 2. Production Build & Prerender Verification (`build` job)

```bash
npm run build
npm run verify:prerender
npm run verify:workers
```

`npm run build` produces the static prerendered bundle and SEO files (`sitemap.xml`, `robots.txt`, `_headers` CSP hashes) under `apps/web-seo/dist/web-seo/browser/`. `npm run verify:prerender` verifies that all public prerendered HTML routes exist, are non-empty, and contain valid `<title>` tags, indexable `robots` meta tags (no `noindex`), and no error fallback markers. `npm run verify:workers` runs an offline `wrangler deploy --dry-run` against `apps/web-seo/wrangler.jsonc` to validate the Workers config, `assets.directory` alignment, and static asset rules (`_headers` / `_redirects`).

### 3. Unit Tests (`unit` job)

```bash
# Root script tests (node:test, including prerender verifier tests) & Angular unit tests (Vitest, single run)
npm test
```

### 4. Playwright E2E Suite (`e2e` job)

Install Chromium once (or after Playwright upgrades):

```bash
npx playwright install --with-deps chromium
```

Run the Playwright E2E suite (builds if needed and serves `apps/web-seo/dist/web-seo/browser/` via `scripts/serve-static.mjs`):

```bash
npm run test:e2e
```

To reuse an existing production build (matches CI's `e2e` job):

```bash
PLAYWRIGHT_SKIP_BUILD=1 npm run test:e2e
```

### 5. Lighthouse CI (`lighthouse` job — blocking on pull requests)

Requires a fresh production build (`npm run build`). Enforces `minScore >= 0.9` errors for Accessibility, Best Practices, and SEO, and warns below `0.7` for Performance (`.lighthouserc.json`):

```bash
npm run build
npx -y @lhci/cli@0.14.0 autorun
```

## Non-Blocking CI Checks

The security audit step runs in the `lint` job with `continue-on-error: true` (reports high-severity advisories without failing the PR):

```bash
npm audit --audit-level=high
npm --prefix apps/web-seo audit --audit-level=high
```

## Live Production SEO Parity Audit (`.github/workflows/seo-live-parity.yml`)

This workflow runs on a daily schedule (`09:00 UTC`) and via manual `workflow_dispatch` against live production (`https://meuterraco.com.br`), checking out `main` by default (matching the Cloudflare Workers production deployment branch) rather than the default `dev` branch. If `scripts/verify-live-seo.mjs` has not yet been promoted to `main`, the workflow records a skip notice in `$GITHUB_STEP_SUMMARY` and exits `0` without installing dependencies. To test unreleased changes on `dev` against a preview deployment, trigger `workflow_dispatch` with `ref: dev` and a custom `base_url`.

It audits live redirects, static SEO artifacts (`robots.txt`, `sitemap.xml`, `llms.txt`, `.well-known/ard.json`), HTML metadata/JSON-LD, and `404` responses, and is **not** an offline local build check:

```bash
# Audit live production SEO parity (defaults to https://meuterraco.com.br; requires network access)
node scripts/verify-live-seo.mjs

# Audit a custom preview or staging URL
node scripts/verify-live-seo.mjs --base-url "https://preview.meuterraco.com.br"
```

## Common Local Development Commands

```bash
# Start Angular dev server (http://localhost:4200)
npm run dev

# Regenerate `branding/tokens.css` and `apps/web-seo/src/theme.generated.css` from `branding/tokens.json`
npm run build:tokens

# Auto-format repository files with Prettier
npm run format

# Start local static preview server on a custom port (after `npm run build`)
npm run start -- --port 3105
```
