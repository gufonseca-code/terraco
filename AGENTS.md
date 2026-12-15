# AGENTS.md — Local Verification & CI Parity Guide

This file is the canonical local verification guide for contributors and coding agents working on `terraco`. Every command below runs from the **monorepo root** and mirrors `.github/workflows/e2e.yml`.

For Angular architecture rules, SSR/zoneless conventions, and design-system guardrails, see [`GEMINI.md`](./GEMINI.md).

## Prerequisites

- **Node.js `24.x`** (pinned in `.nvmrc`, `package.json`, and `apps/web-seo/package.json`).
- **Java (JDK)** — required by the Firebase Emulator Suite (`firebase-tools emulators:exec`) for the Storage rules and Firestore-backed E2E checks.
- **Clean dependency install** (matches CI):

```bash
npm ci && npm --prefix apps/web-seo ci
```

## Blocking CI Checks (`.github/workflows/e2e.yml`)

Run these checks locally before opening or updating a pull request.

### 1. Lint, Format & Typecheck (`lint` job)

```bash
# ESLint (Angular app)
npm run lint

# Prettier formatting check (auto-fix with `npm run format`)
npm run format:check

# TypeScript typecheck (Angular app & unit test specs)
npx tsc -p apps/web-seo/tsconfig.app.json --noEmit
npx tsc -p apps/web-seo/tsconfig.spec.json --noEmit

# Validate Firestore launch seed payload without writing to Firestore
npm run firestore:seed:dry-run
```

### 2. Production Build & Prerender Verification (`build` job)

```bash
npm run build
```

Verify that all six prerendered HTML routes exist after `npm run build`:

- `apps/web-seo/dist/web-seo/browser/index.html`
- `apps/web-seo/dist/web-seo/browser/lancamentos/index.html`
- `apps/web-seo/dist/web-seo/browser/lancamentos/prime-view/index.html`
- `apps/web-seo/dist/web-seo/browser/lancamentos/upside-square/index.html`
- `apps/web-seo/dist/web-seo/browser/lancamentos/horizon/index.html`
- `apps/web-seo/dist/web-seo/browser/lancamentos/brumadinho-165/index.html`

```bash
for route in \
  "apps/web-seo/dist/web-seo/browser/index.html" \
  "apps/web-seo/dist/web-seo/browser/lancamentos/index.html" \
  "apps/web-seo/dist/web-seo/browser/lancamentos/prime-view/index.html" \
  "apps/web-seo/dist/web-seo/browser/lancamentos/upside-square/index.html" \
  "apps/web-seo/dist/web-seo/browser/lancamentos/horizon/index.html" \
  "apps/web-seo/dist/web-seo/browser/lancamentos/brumadinho-165/index.html"
do
  test -f "$route" || { echo "Missing prerendered route: $route"; exit 1; }
done
```

### 3. Unit & Storage Rules Tests (`unit` job)

```bash
# Angular unit tests (Vitest, single run)
npm test

# Firebase Storage security rules tests (requires Java)
npx -y firebase-tools@15.38.1 emulators:exec --only storage --project terraco-a5ff7 "npm run test:storage-rules"
```

### 4. Playwright E2E Suite (`e2e` job)

Install Chromium once (or after Playwright upgrades):

```bash
npx playwright install --with-deps chromium
```

Run the full CI-equivalent E2E suite against a freshly seeded Firestore Emulator (requires Java):

```bash
npx -y firebase-tools@15.38.1 emulators:exec --only firestore --project terraco-a5ff7 "npm run firestore:seed:emulator && npm run test:e2e"
```

> **Local debugging fallback (no emulator seeding):** When iterating locally without Java or the Firestore Emulator, you can run:
>
> ```bash
> PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1
> ```
>
> This fallback skips Firestore emulator seeding and does **not** replace the emulator-backed CI command above.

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

## Common Local Development Commands

```bash
# Start Angular dev server (http://localhost:4200)
npm run dev

# Auto-format Angular source files with Prettier
npm run format

# Start production Angular SSR Express server on a custom port (after `npm run build`)
npm run start -- --port 3105
```
