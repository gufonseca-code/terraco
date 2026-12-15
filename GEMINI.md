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
- See [`AGENTS.md`](./AGENTS.md) for the canonical local CI verification guide (Node.js `24.x`, `npm ci && npm --prefix apps/web-seo ci`, prerender route checks, and non-blocking audits).
- Run commands from the monorepo root:
  - Install (activates Husky + `lint-staged` pre-commit hooks via `prepare`): `npm install && npm --prefix apps/web-seo install`
  - Dev: `npm run dev`
  - Lint & format: `npm run lint` and `npm run format:check`
  - Typecheck (app & specs): `npx tsc -p apps/web-seo/tsconfig.app.json --noEmit` and `npx tsc -p apps/web-seo/tsconfig.spec.json --noEmit`
  - Firestore seed dry-run: `npm run firestore:seed:dry-run`
  - Build (SSR & prerender): `npm run build`
  - Verify prerendered routes: `npm run verify:prerender`
  - SSR server: `npm run start -- --port 3105`
  - Unit tests: `npm test`
  - Firestore indexes: `npm run validate:firestore-indexes`
  - Firestore rules (requires Java): `npx -y firebase-tools@15.38.1 emulators:exec --only firestore --project terraco-a5ff7 "npm run test:firestore-rules"`
  - Storage rules (requires Java): `npx -y firebase-tools@15.38.1 emulators:exec --only storage --project terraco-a5ff7 "npm run test:storage-rules"`
  - All rules & indexes (requires Java): `npx -y firebase-tools@15.38.1 emulators:exec --only firestore,storage --project terraco-a5ff7 "npm run test:rules"`
  - E2E (CI-equivalent with Firestore emulator, requires Java): `npx -y firebase-tools@15.38.1 emulators:exec --only firestore --project terraco-a5ff7 "npm run firestore:seed:emulator && npm run test:e2e"`
  - E2E (local debugging fallback without emulator seeding): `PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1`
  - E2E (reuse existing build): `PLAYWRIGHT_SKIP_BUILD=1 PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1` (fails fast if `apps/web-seo/dist/web-seo/server/server.mjs` is missing)
  - Lighthouse CI (PR-blocking, after `npm run build`): `npx -y @lhci/cli@0.14.0 autorun`
- Commits automatically run `.husky/pre-commit` (`npx --no-install lint-staged`) to validate staged files with ESLint, Prettier, and `npm run firestore:seed:dry-run` (on catalog data changes).
- For UI, SVG, or navigation changes, verify the rendered result (via Playwright/browser/screenshots) rather than relying only on build output.
- When switching major phases or opening parallel workstreams, write a short handoff note with verified decisions and file paths instead of relying on mid-session compaction.
