# Terraço Platform — Agent Guidelines

Monorepo with an Angular prerendered static web app (`apps/web-seo`), shared design tokens (`branding/`), Cloudflare Workers deployment config (`apps/web-seo/wrangler.jsonc`), and Playwright E2E tests (`e2e/`). A mobile app is a future plan, not yet built.

## Critical Gotchas & Conventions

- For general Angular patterns in `apps/web-seo`, follow the `/angular-developer` skill and match existing codebase conventions.
- For frontend visual and UI design work, use the `gemini-frontend-design` skill (`https://github.com/google-gemini/demolab/blob/main/skills/gemini-frontend-design/SKILL.md`) alongside `branding/tokens.css`, `branding/tokens.json`, and `branding/DESIGN.md`.
- Keep the app **zoneless** (`provideZonelessChangeDetection()`); do not introduce `zone.js` or `NgZone`.
- Preserve SVG namespace integrity on layered `<svg>` components using attribute selectors on `<svg:g>` and external `.svg` templates.
- Guard browser-only APIs (`window`, `localStorage`, `IntersectionObserver`, `matchMedia`) in SSR/prerender flows with `afterNextRender()` or `isPlatformBrowser()`.
- Update page titles, meta tags, canonicals, and JSON-LD through `SeoService` (`apps/web-seo/src/app/core/seo.service.ts`) and `DOCUMENT`.

## Verification & Workflow

- See [`AGENTS.md`](./AGENTS.md) for the canonical local CI verification guide (Node.js `24.x`, `npm ci && npm --prefix apps/web-seo ci`, prerender route checks, and non-blocking audits).
- Production deploys `apps/web-seo/dist/web-seo/browser` to **Cloudflare Workers** (`Workers Builds: terraco`) via `apps/web-seo/wrangler.jsonc` and `apps/web-seo/public/_headers`.
- Run commands from the monorepo root:
  - Install (activates Husky + `lint-staged` pre-commit hooks via `prepare`): `npm install && npm --prefix apps/web-seo install`
  - Dev: `npm run dev`
  - Lint: `npm run lint`
  - Format check: `npm run format:check` (auto-fix with `npm run format`)
  - Design tokens parity & guardrails: `npm run check-tokens` (regenerate `branding/tokens.css` and `apps/web-seo/src/theme.generated.css` from `branding/tokens.json` with `npm run build:tokens`)
  - Typecheck: `npm run typecheck`
  - Build (static prerender + SEO assets): `npm run build`
  - Verify prerendered routes: `npm run verify:prerender`
  - Verify Cloudflare Workers config & asset rules (offline dry-run, after `npm run build`): `npm run verify:workers`
  - Static preview server: `npm run start -- --port 3105`
  - Unit tests (root scripts + Angular Vitest): `npm test`
  - E2E: `npm run test:e2e`
  - E2E (reuse existing build, matches CI): `PLAYWRIGHT_SKIP_BUILD=1 npm run test:e2e` (fails fast if `apps/web-seo/dist/web-seo/browser/index.html` is missing)
  - Lighthouse CI (PR-blocking, after `npm run build`): `npx -y @lhci/cli@0.14.0 autorun`
  - Live production SEO parity audit (scheduled daily & manual via `.github/workflows/seo-live-parity.yml`; runs against live production, not offline): `node scripts/verify-live-seo.mjs --base-url "https://meuterraco.com.br"`
- Commits automatically run `.husky/pre-commit` (`npx --no-install lint-staged`) to validate staged files with ESLint and Prettier.
- For UI, SVG, or navigation changes, verify the rendered result (via Playwright/browser/screenshots) rather than relying only on build output.
- When switching major phases or opening parallel workstreams, write a short handoff note with verified decisions and file paths instead of relying on mid-session compaction.
