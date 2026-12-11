# AGENTS.md — Local Verification & CI Guide

Canonical local verification guide for developers and coding agents working in `terraco-website`. Every command below mirrors `.github/workflows/e2e.yml` and `package.json` and must be run from the monorepo root.

## Prerequisites & Setup

- **Node.js:** `24.x` (see `package.json` `engines.node` and `.nvmrc`). Verify with `node -v`.
- **Dependencies:** Install both root and Angular workspace lockfiles cleanly (or run `npm install` locally to also activate Husky git hooks):

```bash
npm ci && npm --prefix apps/web-seo ci
```

## Git Hooks (Husky + lint-staged)

Git hooks are managed from the monorepo root (never inside `apps/web-seo/package.json`) and activate automatically when you run `npm install` at the repository root (via the root `prepare` script, which is a no-op in CI environments where `CI` is set or `.git` is absent):

- **`.husky/pre-commit`**: Runs in strict check-only mode (never auto-mutates or auto-stages files):
  - `npx --no-install lint-staged` (configured in `lint-staged.config.mjs`):
    - Root `eslint --max-warnings=0` on staged `scripts/**/*.{mjs,ts}`, `e2e/**/*.ts`, `playwright.config.ts`, `eslint.config.mjs`, and `lint-staged.config.mjs`.
    - Angular `eslint --max-warnings=0` (executed with `cwd: 'apps/web-seo'` via `apps/web-seo/eslint.config.mjs`) on staged `apps/web-seo/src/**/*.{ts,html}` and `apps/web-seo/eslint.config.mjs`.
    - `prettier --check` (via `.prettierrc`, respecting `.prettierignore`) on staged `.ts`, `.html`, `.css`, `.mjs`, `**/*.json`, and `.github/**/*.yml` files in the linted/formatted source and config paths.
  - Conditionally runs path-gated guardrail scripts when matching paths are staged:
    - `npm run check-data-parity` (catalog data, media manifest/images, or data parity scripts)
    - `npm run check-tokens` (design tokens, theme/global stylesheets, `index.html`, or token scripts)
    - `npm run check-css-hygiene` (design tokens, `apps/web-seo/src/` styles/templates/TS, or CSS hygiene scripts)
    - `npm run check-touch-targets` (non-test `.ts`/`.html` files under `apps/web-seo/src/app/` or `scripts/check-touch-targets.mjs`)
    - `npm run check-copy-hygiene` (non-test `.ts`/`.html` files under `apps/web-seo/src/app/` or `scripts/check-copy-hygiene.mjs`)
    - `npm run check-content-parity` (`README.md`, `apps/web-seo/public/`, `apps/web-seo/src/app/`, `apps/web-seo/src/server.ts`, `e2e/`, or content parity scripts)
    - `npm run validate:firebase-config` (`firebase.json`, `firestore.indexes.json`, `.firebaserc`, `firestore.rules`, `storage.rules`, or `scripts/validate-firebase-config.mjs`)
- **`.husky/pre-push`**: Runs `npm run typecheck` across all three TypeScript configs (`apps/web-seo/tsconfig.app.json`, `apps/web-seo/tsconfig.spec.json`, and `tsconfig.tools.json`).
- `npm test`, `npm run test:e2e`, and `npm run test:rules` are intentionally kept out of git hooks to keep commits fast.

## Blocking CI Checks (`.github/workflows/e2e.yml`)

All commands in the `lint`, `build`, `unit`, `firebase-rules`, and `e2e` jobs block pull requests to `main`.

### 1. Lint, Format, Parity & Typecheck (`lint` job)

```bash
npm run lint
npm run format:check
npm run check-data-parity
npm run check-tokens
npm run check-css-hygiene
npm run check-touch-targets
npm run check-copy-hygiene
npm run check-content-parity
npm run typecheck
npm run firestore:seed:dry-run
```

- `npm run firestore:seed:dry-run` runs on `pull_request` events in CI.
- If `npm run format:check` fails, run `npm run format` to auto-format files with Prettier.
- If `branding/tokens.json` changes, regenerate `branding/tokens.css` with `npm run build:tokens`.

### 2. Build SSR & Prerender (`build` job)

```bash
npm run build
npm run verify:prerender
npm run verify:ssr-smoke
```

- `npm run verify:prerender` verifies all prerendered HTML files under `apps/web-seo/dist/web-seo/browser/` (`/`, `/bairros`, `/privacidade`, `/termos`, all published `/lancamentos/:slug` routes, and all published `/bairros/:slug` routes). `/lancamentos` is dynamically server-rendered via `RenderMode.Server`.

### 3. Unit Tests (`unit` job)

```bash
npm test
npm run test:hosting-redirects && npm run test:live-production
```

### 4. Firebase Rules & Config (`firebase-rules` job)

Validates `firestore.indexes.json`, `firebase.json`, and `.firebaserc` and runs Firestore + Storage security rules unit tests against the local Firebase Emulator Suite (requires Java):

```bash
npm run validate:firebase-config
npm run test:rules
```

- For changes to `firestore.rules`, `storage.rules`, `firestore.indexes.json`, or `firebase.json`, always run `npm run validate:firebase-config && npm run test:rules` locally to match the blocking `firebase-rules` CI job and `.github/workflows/firebase-deploy.yml`.

### 5. Firestore Rules & Playwright E2E (`e2e` job)

CI installs Playwright Chromium (and its OS dependencies) and runs Firestore rules tests, emulator seeding, and Playwright E2E tests inside the Firebase Firestore Emulator:

```bash
# One-time browser + OS dependency setup (or `npx playwright install-deps chromium` if cached)
npx playwright install --with-deps chromium

# Full CI-equivalent emulator-backed Firestore rules + E2E run (requires Java for Firestore Emulator)
npx -y firebase-tools@15.38.1 emulators:exec --only firestore --project terraco-a5ff7 "npm run test:firestore-rules && npm run firestore:seed:emulator && npm run test:e2e"
```

**Local debugging fallback (without Java / Firestore Emulator):**

```bash
PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1
```

- Set `PLAYWRIGHT_SKIP_BUILD=1` to reuse an existing `apps/web-seo/dist` build without rebuilding (used by the CI `e2e` job after downloading the `web-seo-dist` artifact from `build`).

## Non-Blocking / Informational CI Checks

These checks run in CI with `continue-on-error: true` and report findings without failing the workflow:

```bash
# Security audit (runs at the end of the `lint` job)
npm audit --audit-level=high
npm --prefix apps/web-seo audit --audit-level=high

# Lighthouse CI (runs in the `lighthouse` job on pull requests after `npm run build`)
npx -y @lhci/cli@0.14.0 autorun
```

## Local Development Helpers

```bash
# Start Angular dev server (http://localhost:4200)
npm run dev

# Start built Angular SSR Express server on a custom port
npm run start -- --port 3105

# Auto-format code with Prettier
npm run format
```
