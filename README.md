# Terraço Platform (`terraco-platform`)

Curated residential real estate launches platform for Belo Horizonte, MG, architected as a monorepo combining an **Angular SSR & Prerendered SEO Vitrine** (`apps/web-seo/`), shared **Sunlit Terracotta / Warm Brutalism** design tokens (`branding/`), and **Firebase Hosting & Backend Infrastructure** (`firebase.json`, `.firebaserc`). A mobile app is a future plan, not yet built.

---

## Tech Stack

- **Web SEO Vitrine (`apps/web-seo/`):** Angular `22.3.0` (100% Standalone Components, Zoneless Change Detection, Signals-first Reactivity, `@angular/ssr` Hybrid Rendering & Static Prerendering, Incremental Hydration + Event Replay, Router View Transitions)
- **Styling & Design System (`branding/`):** Tailwind CSS `4` (`@tailwindcss/postcss`), canonical design tokens (`branding/tokens.json`, `branding/tokens.css`, `branding/DESIGN.md`)
- **Typography:** `Fraunces` (variable display serif) and `Plus Jakarta Sans` (body & geometric UI sans)
- **Cloud & Hosting (`firebase.json`, `.firebaserc`, `apps/web-seo/apphosting.yaml`):** Firebase project `terraco-a5ff7`, **Firebase App Hosting** (`terraco` backend in `us-east4` at `https://terraco--terraco-a5ff7.us-east4.hosted.app`, connected to `gufonseca-code/terraco`), Firebase Hosting (`web-seo` target), and Firebase Emulator Suite (`auth`, `firestore`, `hosting`, `storage`)
- **CI & Verification (`.github/workflows/e2e.yml`, `.github/workflows/firebase-rules.yml`, `e2e/`):** GitHub Actions CI running ESLint, Prettier format check, app & spec TypeScript typechecks, Firestore seed dry-run, SSR/prerender build + route verification, Vitest unit tests, Firestore/Storage security rules & indexes validation, Firestore emulator-backed Playwright E2E tests, and PR-blocking Lighthouse CI (`.lighthouserc.json`)

---

## Monorepo Architecture

```text
.
├── .github/
│   └── workflows/
│       ├── e2e.yml                # GitHub Actions CI: lint, format, typecheck, build, unit/rules, emulator E2E & Lighthouse
│       └── firebase-rules.yml     # GitHub Actions CI: Firestore/Storage rules & indexes validation + OIDC deploy
├── firebase.json                  # App Hosting (terraco), Multi-site Hosting & Emulator Suite
├── .firebaserc                    # Firebase project (terraco-a5ff7) & hosting targets
├── playwright.config.ts           # Builds & launches the Angular SSR server for E2E verification
├── branding/
│   ├── DESIGN.md                  # Visual direction, typography scale & anti-slop guardrails
│   ├── tokens.css                 # Canonical CSS custom properties (Ipê & Grafite / Sunlit Terracotta)
│   └── tokens.json                # Cross-platform JSON design tokens for Angular
├── e2e/
│   ├── instant-navigation.spec.ts # Instant navigation, SSR metadata, SVG, mobile CTA & footer E2E tests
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
                ├── app.config.ts          # Zoneless, View Transitions, PreloadAllModules & Event Replay
                ├── app.config.server.ts   # Server rendering providers (provideServerRendering(withRoutes(...)))
                ├── app.routes.ts          # Client routes (/, /lancamentos, /lancamentos/:slug, **)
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

| Route                     | Component                                                  | Rendering Mode                          | Purpose                                                                                                 |
| :------------------------ | :--------------------------------------------------------- | :-------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| `/`                       | `HomePageComponent`                                        | `RenderMode.Prerender` (SSG)            | Editorial hero with neighborhood/launch search and 4-layer animated SVG facade                          |
| `/lancamentos`            | `LancamentosPageComponent`                                 | `RenderMode.Prerender` (SSG)            | Curated launch catalog with `FavoriteButtonComponent` and instant SPA links                             |
| `/lancamentos/:slug`      | `LancamentoDetailPageComponent`                            | `RenderMode.Prerender` (all 4 launches) | Launch detail page with specs `<dl>`, WhatsApp CTA, and `RealEstateListing` JSON-LD                     |
| `/bairros`                | `BairrosPageComponent`                                     | `RenderMode.Prerender` (SSG)            | Neighbourhood guides index                                                                              |
| `/bairros/:slug`          | `BairroDetailPageComponent`                                | `RenderMode.Prerender` (all 5 guides)   | "Morar em [bairro]" guide with nearby launches                                                          |
| `/privacidade`, `/termos` | `LegalPageComponent`                                       | `RenderMode.Prerender` (SSG)            | Privacy policy and terms pages                                                                          |
| `/**`                     | `NotFoundPageComponent`                                    | `RenderMode.Server` (SSR)               | Custom `404 / This page could not be found.` handling                                                   |
| `/robots.txt`             | Static + `server.ts`                                       | Static / Express                        | Crawler directives and sitemap reference                                                                |
| `/sitemap.xml`            | Dynamic Express route (`server.ts` + `sitemap-builder.ts`) | Dynamic                                 | XML sitemap generated from LancamentosService/BairrosService (14 URLs with lastmod; images on launches) |

---

## Local Development & Verification

Requires **Node.js `24.x`** (`.nvmrc`) and **Java** for Firebase Emulator commands. See [`AGENTS.md`](./AGENTS.md) for the full CI parity guide (including prerendered route verification, Playwright Chromium setup, and non-blocking security audits).

Run all commands from the monorepo root:

```bash
# Install dependencies (matches CI; automatically activates Husky pre-commit hooks via `prepare`)
npm ci && npm --prefix apps/web-seo ci

# Start Angular development server (http://localhost:4200)
npm run dev

# Lint, format check, typecheck (app, unit specs & root tools/E2E), and Firestore seed dry-run
# (ESLint, Prettier, and catalog seed dry-run also run automatically on staged files via pre-commit hook)
npm run lint
npm run format:check
npm run typecheck
npm run firestore:seed:dry-run

# Build production browser + SSR + prerendered bundles (apps/web-seo/dist/web-seo/)
npm run build

# Verify all prerendered public routes exist and are non-empty
npm run verify:prerender

# Start production Angular SSR Express server on a custom port
npm run start -- --port 3105

# Unit tests
npm test

# Validate Firestore composite indexes configuration
npm run validate:firestore-indexes

# Run Firestore & Storage security rules tests against Firebase Emulators (requires Java)
npx -y firebase-tools@15.38.1 emulators:exec --only firestore --project terraco-a5ff7 "npm run test:firestore-rules"
npx -y firebase-tools@15.38.1 emulators:exec --only storage --project terraco-a5ff7 "npm run test:storage-rules"

# Run index validation + Firestore and Storage rules tests together (requires Java)
npx -y firebase-tools@15.38.1 emulators:exec --only firestore,storage --project terraco-a5ff7 "npm run test:rules"

# Playwright E2E suite against seeded Firestore Emulator (CI-equivalent, requires Java)
npx -y firebase-tools@15.38.1 emulators:exec --only firestore --project terraco-a5ff7 "npm run firestore:seed:emulator && npm run test:e2e"

# Local debugging fallback without Firestore emulator seeding
PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1

# Lighthouse CI (PR-blocking, requires `npm run build` first)
npx -y @lhci/cli@0.14.0 autorun
```

### Pre-Commit Hooks (Husky & `lint-staged`)

Running `npm install` at the repository root configures Git hooks via Husky (`.husky/pre-commit`). Before each commit, `lint-staged` runs strict checks on staged files only:

- **ESLint** (`apps/web-seo/eslint.config.mjs`) on staged `apps/web-seo/src/**/*.{ts,html}` files.
- **Prettier check** (`.prettierrc`) on staged `apps/web-seo/src/**/*.{ts,html,css}` files.
- **Catalog seed dry-run** (`npm run firestore:seed:dry-run`) when staged files include `apps/web-seo/src/app/core/lancamentos.data.ts`, `apps/web-seo/src/app/core/bairros.data.ts`, or the Firestore catalog loader/seed scripts.
