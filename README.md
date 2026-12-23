# Terraço Platform (`terraco-platform`)

Curated residential real estate launches platform for Belo Horizonte, MG, architected as a monorepo combining an **Angular Prerendered Static SEO Vitrine** (`apps/web-seo/`), shared **Sunlit Terracotta / Warm Brutalism** design tokens (`branding/`), and **Cloudflare Workers Static Deployment** (`apps/web-seo/wrangler.jsonc`). A mobile app is a future plan, not yet built.

---

## Tech Stack

- **Web SEO Vitrine (`apps/web-seo/`):** Angular `22.3` (100% Standalone Components, Zoneless Change Detection, Signals-first Reactivity, Static Prerendering via `@angular/ssr` with `outputMode: "static"`, Incremental Hydration + Event Replay, Router View Transitions)
- **Styling & Design System (`branding/`):** Tailwind CSS `4` (`@tailwindcss/postcss`), canonical design tokens (`branding/tokens.json`, `branding/tokens.css`, `branding/DESIGN.md`)
- **Typography:** `Fraunces` (variable display serif) and `Plus Jakarta Sans` (body & geometric UI sans)
- **Cloud & Hosting (`apps/web-seo/wrangler.jsonc`, `apps/web-seo/public/_headers`):** **Cloudflare Workers** (`terraco` worker deployed via `Workers Builds: terraco` from `gufonseca-code/terraco`), serving static prerendered assets from `apps/web-seo/dist/web-seo/browser` at `https://meuterraco.com.br` with security and cache headers defined in `apps/web-seo/public/_headers`
- **CI & Verification (`.github/workflows/e2e.yml`, `.github/workflows/seo-live-parity.yml`, `e2e/`):** GitHub Actions CI running ESLint, Prettier format check, design tokens parity & guardrails (`npm run check-tokens`), app/spec/tools TypeScript typechecks, static prerender build + route verification + Cloudflare Workers config verification (`npm run verify:workers`), script & Vitest unit tests, Playwright E2E tests, PR-blocking Lighthouse CI (`.lighthouserc.json`), and scheduled/manual live production SEO parity audits (`seo-live-parity.yml`)

---

## Monorepo Architecture

```text
.
├── .github/
│   └── workflows/
│       ├── e2e.yml                # GitHub Actions CI: lint, format, tokens, typecheck, build, workers, unit, E2E & Lighthouse
│       └── seo-live-parity.yml    # Scheduled/manual live production SEO parity audit against meuterraco.com.br
├── playwright.config.ts           # Builds & launches the static preview server for E2E verification
├── scripts/
│   ├── build-design-tokens.mjs    # Generates branding/tokens.css & apps/web-seo/src/theme.generated.css from branding/tokens.json
│   ├── check-design-tokens.mjs    # Verifies design token parity & styling guardrails (`npm run check-tokens`)
│   ├── serve-static.mjs           # Local static preview server applying apps/web-seo/public/_headers
│   ├── verify-live-seo.mjs        # Audits live production redirects, static SEO artifacts, metadata, JSON-LD & 404s
│   └── verify-prerender-routes.mjs # Verifies all expected prerendered HTML routes exist and are non-empty
├── branding/
│   ├── DESIGN.md                  # Visual direction, typography scale & anti-slop guardrails
│   ├── tokens.css                 # Canonical CSS custom properties (Ipê & Grafite / Sunlit Terracotta)
│   └── tokens.json                # Cross-platform JSON design tokens for Angular
├── e2e/
│   ├── instant-navigation.spec.ts # Instant navigation, metadata, SVG, mobile CTA & footer E2E tests
│   ├── csp-headers.spec.ts        # Security & cache header verification
│   └── sitemap.spec.ts            # Static sitemap E2E tests
└── apps/
    └── web-seo/                   # Angular Prerendered SEO & High-Conversion Vitrine (meuterraco.com.br)
        ├── wrangler.jsonc         # Cloudflare Workers static asset deployment configuration
        ├── angular.json           # Angular CLI build & static prerender configuration (outputMode: "static")
        ├── public/                # Static assets (images, robots.txt, _headers, .well-known/)
        ├── scripts/
        │   └── generate-static-seo.mjs # Generates static sitemap.xml, robots.txt & build-time CSP script hashes
        └── src/
            ├── index.html         # Root pt-BR shell, Google Fonts & default OpenGraph/Twitter tags
            ├── styles.css         # Tailwind CSS v4 @theme inline tokens, component primitives & 60fps keyframes
            ├── main.ts            # Client bootstrap with Zoneless & Incremental Hydration
            ├── main.server.ts     # Server bootstrap used for build-time Prerendering
            └── app/
                ├── app.ts                 # Root AppComponent (<router-outlet />)
                ├── app.config.ts          # Zoneless, View Transitions, PreloadAllModules & Event Replay
                ├── app.config.server.ts   # Prerendering providers (provideServerRendering(withRoutes(...)))
                ├── app.routes.ts          # Client routes (/, /lancamentos, /lancamentos/:slug, /bairros, **)
                ├── app.routes.server.ts   # Static ServerRoutes (RenderMode.Prerender + getPrerenderParams)
                ├── core/                  # Signals-first services (LancamentosService, FavoritesService, SeoService)
                ├── components/
                │   ├── hero/              # 4-layer architectural SVG scene (g[app...] selectors + .svg templates) & search
                │   ├── layout/            # Navbar, NavbarLinks, Footer & animated TerracoLogo
                │   └── launches/          # LaunchExplorer, PrimeViewLanding (with JSON-LD) & FavoriteButton
                └── pages/                 # HomePage, LancamentosPage, LancamentoDetailPage & NotFoundPage
```

### Static Prerendering Strategy (`apps/web-seo`)

`apps/web-seo/angular.json` builds with `outputMode: "static"`, prerendering all public discovery routes and `/404` into static HTML at build time (`apps/web-seo/src/app/app.routes.server.ts`). Cloudflare Workers serves `apps/web-seo/dist/web-seo/browser` with `html_handling: "drop-trailing-slash"` and `not_found_handling: "404-page"` (`apps/web-seo/wrangler.jsonc`):

| Route                     | Component                                             | Rendering Mode                        | Purpose                                                                             |
| :------------------------ | :---------------------------------------------------- | :------------------------------------ | :---------------------------------------------------------------------------------- |
| `/`                       | `HomePageComponent`                                   | `RenderMode.Prerender` (SSG)          | Editorial hero with neighborhood/launch search and 4-layer animated SVG facade      |
| `/lancamentos`            | `LancamentosPageComponent`                            | `RenderMode.Prerender` (SSG)          | Curated launch catalog with `FavoriteButtonComponent` and instant SPA links         |
| `/lancamentos/:slug`      | `LancamentoDetailPageComponent`                       | `RenderMode.Prerender` (all launches) | Launch detail page with specs `<dl>`, WhatsApp CTA, and `RealEstateListing` JSON-LD |
| `/bairros`                | `BairrosPageComponent`                                | `RenderMode.Prerender` (SSG)          | Neighbourhood guides index                                                          |
| `/bairros/:slug`          | `BairroDetailPageComponent`                           | `RenderMode.Prerender` (all guides)   | "Morar em [bairro]" guide with nearby launches                                      |
| `/privacidade`, `/termos` | `LegalPageComponent`                                  | `RenderMode.Prerender` (SSG)          | Privacy policy and terms pages                                                      |
| `/404` (`/**`)            | `NotFoundPageComponent`                               | `RenderMode.Prerender` + `404-page`   | Custom `404` page served by Cloudflare Workers for unknown paths                    |
| `/robots.txt`             | Build-time static (`scripts/generate-static-seo.mjs`) | Static                                | Crawler directives and sitemap reference                                            |
| `/sitemap.xml`            | Build-time static (`scripts/generate-static-seo.mjs`) | Static                                | XML sitemap generated from catalog data (`LancamentosService` / `BairrosService`)   |

---

## Local Development & Verification

Requires **Node.js `24.x`** (`.nvmrc`). See [`AGENTS.md`](./AGENTS.md) for the full CI parity guide (including prerendered route verification, Playwright Chromium setup, and non-blocking security audits).

Run all commands from the monorepo root:

```bash
# Install dependencies (matches CI; automatically activates Husky pre-commit hooks via `prepare`)
npm ci && npm --prefix apps/web-seo ci

# Start Angular development server (http://localhost:4200)
npm run dev

# Lint, format check, design tokens parity, and typecheck (app, unit specs & root tools/E2E)
# (ESLint and Prettier also run automatically on staged files via pre-commit hook)
npm run lint
npm run format:check
npm run check-tokens # Regenerate token CSS from branding/tokens.json with `npm run build:tokens`
npm run typecheck

# Build static prerendered bundle & SEO assets (apps/web-seo/dist/web-seo/browser/)
npm run build

# Verify all prerendered public routes exist and are non-empty
npm run verify:prerender

# Verify Cloudflare Workers config & static asset rules (offline dry-run, after `npm run build`)
npm run verify:workers

# Start local static preview server on a custom port (after `npm run build`)
npm run start -- --port 3105

# Unit tests (root script tests + Angular Vitest suite)
npm test

# Playwright E2E suite (matches CI; add PLAYWRIGHT_SKIP_BUILD=1 to reuse an existing build)
npm run test:e2e

# Lighthouse CI (PR-blocking, requires `npm run build` first)
npx -y @lhci/cli@0.14.0 autorun

# Live production SEO parity audit (scheduled daily & manual via .github/workflows/seo-live-parity.yml;
# runs against live production over the network, not offline against a local build)
node scripts/verify-live-seo.mjs --base-url "https://meuterraco.com.br"
```

### Pre-Commit Hooks (Husky & `lint-staged`)

Running `npm install` at the repository root configures Git hooks via Husky (`.husky/pre-commit`). Before each commit, `lint-staged` runs strict checks on staged files only:

- **Root ESLint** (`eslint.config.mjs`, `--max-warnings=0`) on staged `playwright.config.ts`, `e2e/**/*.ts`, `scripts/**/*.{ts,mjs}`, and `eslint.config.mjs` files.
- **Angular ESLint** (`apps/web-seo/eslint.config.mjs`, `--max-warnings=0`) on staged `apps/web-seo/src/**/*.{ts,html}` files.
- **Repository-wide Prettier check** (`.prettierrc`, respecting `.prettierignore` and ignoring unknown file types) on all staged files.
