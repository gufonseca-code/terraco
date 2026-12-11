# Terraço Platform — Agent Guidelines

Monorepo with an Angular SSR/prerendered web app (`apps/web-seo`), shared design tokens (`branding/`), Firebase config (`firebase.json`, `.firebaserc`), and Playwright E2E tests (`e2e/`). A mobile app is a future plan, not yet built.

## Critical Gotchas & Conventions
- For general Angular patterns in `apps/web-seo`, follow the `/angular-developer` skill and match existing codebase conventions.
- For frontend visual and UI design work, use the `gemini-frontend-design` skill (`https://github.com/google-gemini/demolab/blob/main/skills/gemini-frontend-design/SKILL.md`) alongside `branding/tokens.css`, `branding/tokens.json`, and `branding/DESIGN.md`.
- Keep the app **zoneless** (`provideZonelessChangeDetection()`); do not introduce `zone.js` or `NgZone`.
- Preserve SVG namespace integrity on layered `<svg>` components using attribute selectors on `<svg:g>` and external `.svg` templates.
- Guard browser-only APIs (`window`, `localStorage`, `IntersectionObserver`, `matchMedia`) in SSR/prerender flows with `afterNextRender()` or `isPlatformBrowser()`.
- Update page titles, meta tags, canonicals, and JSON-LD through `SeoService` (`apps/web-seo/src/app/core/seo.service.ts`) and `DOCUMENT`.

## Verification & Workflow
- See `AGENTS.md` as the single source of truth for prerequisites (Node.js 24, `npm ci && npm --prefix apps/web-seo ci`) and local CI verification.
- Running `npm install` at the monorepo root activates Husky git hooks automatically (skipped when `CI` is set or `.git` is absent):
  - `.husky/pre-commit`: runs `lint-staged` in strict check-only mode (`eslint --max-warnings=0`, `prettier --check`) plus conditional `check-data-parity`, `check-tokens`, and `check-css-hygiene` checks.
  - `.husky/pre-push`: runs `npm run typecheck` across all three TypeScript configs.
- Run commands from the monorepo root:
  - Dev: `npm run dev`
  - Build: `npm run build`
  - SSR server: `npm run start -- --port 3105`
  - Security audit (root): `npm audit --audit-level=high`
  - Security audit (web-seo): `npm run check-audit:web-seo`
  - E2E: `PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1`
  - Dev / SSR server: `npm run dev` | `npm run start -- --port 3105`
  - Lint, format, parity & typecheck (`lint` job): `npm run lint`, `npm run format:check` (fix with `npm run format`), `npm run check-data-parity`, `npm run check-tokens`, `npm run check-css-hygiene`, `npm run check-touch-targets`, `npm run check-copy-hygiene`, `npm run check-content-parity`, `npm run typecheck`, `npm run firestore:seed:dry-run`, `npm audit --audit-level=high`, `npm run check-audit:web-seo`
  - Build & SSR verification (`build` job): `npm run build`, `npm run verify:prerender`, `npm run verify:ssr-smoke`
  - Unit tests (`unit` job): `npm test`, `npm run test:hosting-redirects && npm run test:live-production`
  - Firebase rules & config (`firebase-rules` job; requires Java): `npm run validate:firebase-config && npm run test:rules`
  - E2E with Firebase Emulators (`e2e` job): `npx -y firebase-tools@15.38.1 emulators:exec --only firestore,storage --project terraco-a5ff7 "npm run test:firestore-rules && npm run test:storage-rules && npm run firestore:seed:emulator && npm run test:e2e"`
  - Standalone E2E fallback (local debugging without Java/Emulator): `PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1` (add `PLAYWRIGHT_SKIP_BUILD=1` to reuse an existing local `apps/web-seo/dist` build)
- For UI, SVG, or navigation changes, verify the rendered result (via Playwright/browser/screenshots) rather than relying only on build output.
- When switching major phases or opening parallel workstreams, write a short handoff note with verified decisions and file paths instead of relying on mid-session compaction.
