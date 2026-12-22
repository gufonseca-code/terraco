/** @type {import('lint-staged').Configuration} */
export default {
  '{playwright.config.ts,e2e/**/*.ts,scripts/**/*.{ts,mjs},eslint.config.mjs}': [
    './node_modules/.bin/eslint --max-warnings=0',
  ],
  'apps/web-seo/src/**/*.{ts,html}': [
    './apps/web-seo/node_modules/.bin/eslint --config apps/web-seo/eslint.config.mjs --max-warnings=0',
  ],
  '*': ['./node_modules/.bin/prettier --check --ignore-unknown --ignore-path .prettierignore'],
};
