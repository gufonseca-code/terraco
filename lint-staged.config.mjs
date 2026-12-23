/** @type {import('lint-staged').Configuration} */
export default {
  '{playwright.config.ts,e2e/**/*.ts,scripts/**/*.{ts,mjs},*.config.mjs}': [
    './node_modules/.bin/eslint --max-warnings=0',
  ],
  '{apps/web-seo/src/**/*.{ts,html},apps/web-seo/**/*.mjs}': [
    './apps/web-seo/node_modules/.bin/eslint --config apps/web-seo/eslint.config.mjs --max-warnings=0',
  ],
  '{branding/tokens.{json,css},apps/web-seo/src/{theme.generated,styles}.css,apps/web-seo/src/app/**/*.{ts,html},scripts/{build,check}-design-tokens.mjs}':
    () => 'npm run check-tokens',
  '*': ['./node_modules/.bin/prettier --check --ignore-unknown --ignore-path .prettierignore'],
};
