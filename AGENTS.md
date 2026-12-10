# Terraço Platform — Agent Guidelines

Monorepo with an Angular SSR/prerendered web app (`apps/web-seo`), shared design tokens (`branding/`), Firebase config & security rules (`firebase.json`, `.firebaserc`, `firestore.rules`, `storage.rules`, `firestore.indexes.json`), and Playwright E2E tests (`e2e/`). A mobile app is a future plan, not yet built.

## Critical Gotchas & Conventions
- Keep the app **zoneless** (`provideZonelessChangeDetection()`); do not introduce `zone.js` or `NgZone`.
- Preserve SVG namespace integrity on layered `<svg>` components using attribute selectors on `<svg:g>` and external `.svg` templates.
- Guard browser-only APIs (`window`, `localStorage`, `IntersectionObserver`, `matchMedia`) in SSR/prerender flows with `afterNextRender()` or `isPlatformBrowser()`.
- Update page titles, meta tags, canonicals, and JSON-LD through `SeoService` (`apps/web-seo/src/app/core/seo.service.ts`) and `DOCUMENT`.

## Verification & Workflow
Run commands from the monorepo root:
- Dev: `npm run dev`
- Build: `npm run build`
- Lint & format: `npm run lint && npm run format:check`
- Typecheck: `npm run typecheck`
- Unit tests: `npm test`
- Firebase config validation: `npm run validate:firebase-config`
- Firebase security rules tests (Firestore & Storage emulators, requires Java): `npm run test:rules`
- SSR server: `npm run start -- --port 3105`
- E2E: `PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1`

For changes to `firestore.rules`, `storage.rules`, `firestore.indexes.json`, or `firebase.json`, always run `npm run validate:firebase-config && npm run test:rules` locally to match the blocking `firebase-rules` CI job and `.github/workflows/firebase-deploy.yml`.
