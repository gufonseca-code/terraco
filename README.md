# Terraço Platform (`terraco-platform`)

Curated residential real estate launches platform for Belo Horizonte, MG, architected as a monorepo combining an **Angular SSR & Prerendered SEO Vitrine** (`apps/web-seo/`), shared **Bairro Arborizado & Warm Tech** design tokens (`branding/`), and **Firebase Hosting & Backend Infrastructure** (`firebase.json`, `.firebaserc`). A mobile app is a future plan, not yet built.

---

## Tech Stack

- **Web SEO Vitrine (`apps/web-seo/`):** Angular `22.3.0` (100% Standalone Components, Zoneless Change Detection, Signals-first Reactivity, `@angular/ssr` Hybrid Rendering & Static Prerendering, Incremental Hydration + Event Replay, Router View Transitions)
- **Styling & Design System (`branding/`):** Tailwind CSS `4` (`@tailwindcss/postcss`), canonical design tokens (`branding/tokens.json` as single source of truth, `branding/tokens.css` generated via `npm run build:tokens`, and `branding/DESIGN.md`)
- **Typography:** `Fraunces` (variable display serif) and `Plus Jakarta Sans` (body & geometric UI sans)
- **Cloud & Hosting (`firebase.json`, `.firebaserc`, `apps/web-seo/apphosting.yaml`):** Firebase project `terraco-a5ff7`, **Firebase App Hosting** (`terraco` backend in `us-east4` at `https://terraco--terraco-a5ff7.us-east4.hosted.app`, connected to `gufonseca-code/terraco`), Firebase Hosting (`web-seo` target), and Firebase Emulator Suite (`auth`, `firestore`, `hosting`, `storage`)
- **CI & Verification (`.github/workflows/e2e.yml`, `.github/workflows/firebase-deploy.yml`, `e2e/`):** GitHub Actions CI with 6 jobs — `lint` (ESLint, Prettier, data/token/CSS/touch-target/copy/content parity checks, TypeScript typecheck, Firestore seed dry-run, and non-blocking `npm audit`), `build` (Angular SSR/prerender build, prerender verification, and SSR smoke check), `unit` (Angular unit tests and release verification script tests), `firebase-rules` (Firebase JSON config validation and Firestore/Storage security rules unit tests), `e2e` (Firestore rules + emulator-seeded Playwright `@playwright/test` suite across 9 spec files: `consent-banner.spec.ts`, `focus-obscuration.spec.ts`, `instant-navigation.spec.ts`, `meta-pixel.spec.ts`, `mobile-a11y.spec.ts`, `onsite-lead-form.spec.ts`, `reduced-motion.spec.ts`, `security-headers.spec.ts`, and `sitemap.spec.ts`), and informational `lighthouse` (Lighthouse CI on PRs)

---

## Monorepo Architecture

```text
.
├── .github/
│   └── workflows/
│       ├── e2e.yml                # GitHub Actions CI: lint, build, unit, firebase-rules, e2e & informational lighthouse jobs
│       └── firebase-deploy.yml    # OIDC WIF auto-deploy for Firebase rules, indexes & hosting on main
├── firebase.json                  # App Hosting (terraco), Multi-site Hosting & Emulator Suite
├── .firebaserc                    # Firebase project (terraco-a5ff7) & hosting targets
├── playwright.config.ts           # Builds & launches the Angular SSR server for E2E verification
├── branding/
│   ├── DESIGN.md                  # Visual direction, typography scale & anti-slop guardrails
│   ├── tokens.css                 # Auto-generated CSS custom properties from tokens.json (`npm run build:tokens`)
│   └── tokens.json                # Single source of truth for cross-platform design tokens
├── e2e/
│   ├── consent-banner.spec.ts     # Cookie consent banner persistence & keyboard flow E2E tests
│   ├── focus-obscuration.spec.ts  # WCAG 2.2 focus obscuration & sticky chrome E2E tests
│   ├── instant-navigation.spec.ts # Instant navigation, SSR metadata, SVG, mobile CTA & footer E2E tests
│   ├── meta-pixel.spec.ts         # Meta Pixel consent-gated tracking E2E tests
│   ├── mobile-a11y.spec.ts        # Mobile accessibility & touch-target E2E tests
│   ├── onsite-lead-form.spec.ts   # On-site visit & callback form + POST /api/leads E2E tests
│   ├── reduced-motion.spec.ts     # prefers-reduced-motion compliance E2E tests
│   ├── security-headers.spec.ts   # CSP & HTTP security headers E2E tests
│   └── sitemap.spec.ts            # Dynamic sitemap E2E tests
└── apps/
    └── web-seo/                   # Angular SSR/Prerendered SEO & High-Conversion Vitrine (meuterraco.com.br)
        ├── apphosting.yaml        # Firebase App Hosting Cloud Run runtime configuration
        ├── angular.json           # Angular CLI build, SSR, prerender & allowedHosts (*.hosted.app, etc.)
        ├── public/                # Static assets (images/lancamentos/prime-view.webp, robots.txt)
        └── src/
            ├── index.html         # Root pt-BR shell, Google Fonts & default OpenGraph/Twitter tags
            ├── styles.css         # Tailwind CSS v4 @theme inline tokens, component primitives & 60fps keyframes
            ├── main.ts            # Client bootstrap with Zoneless & Incremental Hydration
            ├── main.server.ts     # Server bootstrap for Angular SSR & build-time Prerendering
            ├── server.ts          # Express SSR entry point (--port support, /robots.txt & /sitemap.xml routes)
            └── app/
                ├── app.ts                 # Root AppComponent (<router-outlet />)
                ├── app.config.ts          # Zoneless, withViewTransitions, withComponentInputBinding, withInMemoryScrolling & Event Replay
                ├── app.config.server.ts   # Server rendering providers (provideServerRendering(withRoutes(...)))
                ├── app.routes.ts          # Client routes (/, /lancamentos, /lancamentos/:slug, /bairros, /privacidade, /termos, **)
                ├── app.routes.server.ts   # Hybrid ServerRoutes (RenderMode.Prerender + getPrerenderParams)
                ├── core/                  # Signals-first services (LancamentosService, FavoritesService, SeoService)
                ├── components/
                │   ├── hero/              # 4-layer architectural SVG scene (g[app...] selectors + .svg templates) & search
                │   ├── layout/            # Navbar, NavbarLinks, Footer & animated TerracoLogo
                │   └── launches/          # LaunchExplorer, PrimeViewLanding (with JSON-LD) & FavoriteButton
                └── pages/                 # HomePage, LancamentosPage, LancamentoDetailPage & NotFoundPage
```

### Hybrid Rendering & Prerender Strategy (`apps/web-seo`)

All public discovery routes are configured in `apps/web-seo/src/app/app.routes.server.ts` to prerender into static HTML at build time (`RenderMode.Prerender`), while dynamic unknown paths fall back to server rendering (`RenderMode.Server`):

| Route                     | Component                                                  | Rendering Mode                          | Purpose                                                                                                                                         |
| :------------------------ | :--------------------------------------------------------- | :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                       | `HomePageComponent`                                        | `RenderMode.Prerender` (SSG)            | Editorial hero with neighborhood/launch search and 4-layer animated SVG facade                                                                  |
| `/comparar`               | `CompararPageComponent`                                    | `RenderMode.Server` (SSR)               | Server-rendered side-by-side comparison table (`?comparar=<slugs>`) with dynamic Open Graph metadata, `noindex, follow`, and `ItemList` JSON-LD |
| `/lancamentos`            | `LancamentosPageComponent`                                 | `RenderMode.Prerender` (SSG)            | Curated launch catalog with `FavoriteButtonComponent` and instant SPA links                                                                     |
| `/lancamentos`            | `LancamentosPageComponent`                                 | `RenderMode.Server` (SSR)               | Curated launch catalog with query-filtered SSR, `FavoriteButtonComponent`, and instant SPA links                                                |
| `/lancamentos/:slug`      | `LancamentoDetailPageComponent`                            | `RenderMode.Prerender` (all 4 launches) | Launch detail page with specs `<dl>`, WhatsApp CTA, and `RealEstateListing` JSON-LD                                                             |
| `/bairros`                | `BairrosPageComponent`                                     | `RenderMode.Prerender` (SSG)            | Neighbourhood guides index                                                                                                                      |
| `/bairros/:slug`          | `BairroDetailPageComponent`                                | `RenderMode.Prerender` (all 5 guides)   | "Morar em [bairro]" guide with nearby launches                                                                                                  |
| `/privacidade`, `/termos` | `LegalPageComponent`                                       | `RenderMode.Prerender` (SSG)            | Privacy policy and terms pages                                                                                                                  |
| `/**`                     | `NotFoundPageComponent`                                    | `RenderMode.Server` (SSR)               | Custom `404 / Esta página não foi encontrada.` handling                                                                                         |
| `/robots.txt`             | Static + `server.ts`                                       | Static / Express                        | Crawler directives and sitemap reference                                                                                                        |
| `/sitemap.xml`            | Dynamic Express route (`server.ts` + `sitemap-builder.ts`) | Dynamic                                 | XML sitemap generated from LancamentosService/BairrosService (14 URLs with lastmod; images on launches)                                         |

---

## Local Development & Verification

Requires **Node.js 24** (see `.nvmrc` and `package.json`). See [`AGENTS.md`](./AGENTS.md) for the complete local CI verification reference. Run all commands from the monorepo root. Running `npm install` at the repository root automatically activates Husky git hooks (`.husky/pre-commit` runs `lint-staged` with strict ESLint `--max-warnings=0`, Prettier `--check`, and relevant parity checks; `.husky/pre-push` runs `npm run typecheck`). The `prepare` script skips hook installation in CI environments (`CI` set) or when `.git` is absent.

```bash
# Install dependencies (activates Husky git hooks locally; use `npm ci && npm --prefix apps/web-seo ci` for a clean CI-equivalent install)
npm install && npm --prefix apps/web-seo install

# Start Angular development server (http://localhost:4200)
npm run dev

# Regenerate design tokens (branding/tokens.json -> branding/tokens.css) when tokens change
npm run build:tokens

# Blocking lint, format, parity, typecheck & seed dry-run checks (`lint` job)
npm run lint
npm run format:check        # Fix formatting with: npm run format
npm run check-data-parity
npm run check-tokens
npm run check-css-hygiene
npm run check-touch-targets
npm run check-copy-hygiene
npm run check-content-parity
npm run typecheck
npm run firestore:seed:dry-run

# Build production browser + SSR + prerendered bundles and verify output (`build` job)
npm run build
npm run verify:prerender
npm run verify:ssr-smoke

# Run Angular and release verification script unit tests (`unit` job)
npm test
npm run test:hosting-redirects && npm run test:live-production

# Run Angular unit tests
npm test

# Start production Angular SSR Express server on a custom port
npm run start -- --port 3105

# Run Firebase config validation and Firestore/Storage security rules tests (`firebase-rules` job; requires Java)
npm run validate:firebase-config
npm run test:rules

# Run Firestore rules and Playwright E2E tests against the Firestore Emulator (`e2e` job; requires Java)
npx playwright install --with-deps chromium
npx -y firebase-tools@15.38.1 emulators:exec --only firestore --project terraco-a5ff7 "npm run test:firestore-rules && npm run firestore:seed:emulator && npm run test:e2e"

# Standalone Playwright E2E fallback for local debugging (without Firestore Emulator)
PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1
```

### Firebase Security Rules & Automated Deployment

- **Pull Request Gate (`.github/workflows/e2e.yml`):** The `firebase-rules` job validates `firestore.indexes.json`, `firebase.json`, and `.firebaserc` (`npm run validate:firebase-config`) and runs Firestore + Storage rules unit tests (`npm run test:rules`) against the local Firebase Emulator Suite (`firebase-tools@15.38.1`).
- **Production Auto-Deploy (`.github/workflows/firebase-deploy.yml`):** Pushes to `main` touching `firestore.rules`, `storage.rules`, `firestore.indexes.json`, or `firebase.json` (plus manual `workflow_dispatch` runs with a fixed target choice) re-run rules validation, authenticate to `terraco-a5ff7` via Google Cloud OIDC Workload Identity Federation (`GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_FIREBASE_DEPLOY_SERVICE_ACCOUNT`, zero stored keys), build `apps/web-seo` when `firebase.json` changes, and deploy only the affected Firebase targets.
- **Classic Hosting Mirror Redirects (`.github/workflows/deploy-hosting-redirects.yml`, `.github/workflows/check-hosting-redirects.yml`):** Deploys `hosting:web-seo` (`infra/hosting-redirect`) to `terraco-a5ff7` on pushes to `main` or `workflow_dispatch` and probes both mirror domains (`terraco-a5ff7.web.app` and `terraco-a5ff7.firebaseapp.com`) every 6 hours for HTTP 301 redirects and `X-Robots-Tag: noindex, nofollow`. When CI is unavailable, run `npm run deploy:hosting-redirects` as a manual fallback.
