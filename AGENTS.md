# Terraço Platform — Agent & Contributor Guidelines

Monorepo with an Angular SSR/prerendered web app (`apps/web-seo/`), shared design tokens (`branding/`), Firebase config (`firebase.json`, `.firebaserc`), and Playwright E2E tests (`e2e/`). A mobile app is a future plan, not yet built.

## Architecture & Conventions

- Keep the Angular app **zoneless** (`provideZonelessChangeDetection()`); do not introduce `zone.js` or `NgZone`.
- Use standalone components and Signals-first reactivity in `apps/web-seo/`.
- Treat `branding/tokens.json` as the single source of truth for design tokens. Regenerate `branding/tokens.css` and `apps/web-seo/src/generated/theme.css` with `npm run build:tokens` after editing tokens.
- Avoid arbitrary Tailwind hex color utilities (`bg-[#...]`, `text-[#...]`, etc.); use semantic theme tokens from `apps/web-seo/src/styles.css`.
- Preserve SVG namespace integrity on layered `<svg>` components using attribute selectors on `<svg:g>` and external `.svg` templates.
- Guard browser-only APIs (`window`, `localStorage`, `IntersectionObserver`, `matchMedia`) in SSR/prerender flows with `afterNextRender()` or `isPlatformBrowser()`.
- Update page titles, meta tags, canonicals, and JSON-LD through `SeoService` (`apps/web-seo/src/app/core/seo.service.ts`) and `DOCUMENT`.

## Git Hooks (Husky + lint-staged)

Git hooks are managed from the monorepo root (never inside `apps/web-seo/package.json`) and activate automatically when you run `npm install` at the repository root (via the root `prepare` script, which is a no-op in CI environments where `CI` is set or `.git` is absent):

- **`.husky/pre-commit`**: Runs in strict check-only mode (never auto-mutates or auto-stages files):
  - `npx --no-install lint-staged` (configured in `lint-staged.config.mjs`):
    - Root `eslint --max-warnings=0` on staged `scripts/**/*.{mjs,ts}`, `e2e/**/*.ts`, and `playwright.config.ts`.
    - Angular `eslint --max-warnings=0` (via `apps/web-seo/eslint.config.mjs`) on staged `apps/web-seo/src/**/*.{ts,html}`.
    - `prettier --check` (via `.prettierrc`) on staged `.ts`, `.html`, `.css`, and `.mjs` files in the linted/formatted source paths.
  - Conditionally runs `npm run check-data-parity`, `npm run check-tokens`, and `npm run check-css-hygiene` when relevant catalog, token, or stylesheet/component paths are staged.
- **`.husky/pre-push`**: Runs `npm run typecheck` across all three TypeScript configs (`apps/web-seo/tsconfig.app.json`, `apps/web-seo/tsconfig.spec.json`, and `tsconfig.tools.json`).
- `npm test` and `npm run test:e2e` are intentionally kept out of git hooks to keep commits fast.

## Local Verification Commands

Run all commands from the monorepo root. These mirror the static checks in `.github/workflows/e2e.yml`:

```bash
# Install dependencies (activates Husky git hooks locally)
npm install
npm --prefix apps/web-seo install

# Six core static verification checks (mirroring CI lint job)
npm run lint
npm run format:check        # Fix formatting with: npm run format
npm run check-data-parity
npm run check-tokens
npm run check-css-hygiene
npm run typecheck

# Additional CI static checks
npm run check-touch-targets
npm run check-copy-hygiene
npm run check-content-parity

# Development, build, unit tests & E2E
npm run dev
npm run build
npm test
npm run start -- --port 3105
PLAYWRIGHT_PORT=3105 npm run test:e2e -- --workers=1
```

For UI, SVG, or navigation changes, verify the rendered result (via Playwright/browser/screenshots) rather than relying only on build output.
