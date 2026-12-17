/** @type {import('lint-staged').Configuration} */
export default {
  'apps/web-seo/src/**/*.{ts,html}': [
    './apps/web-seo/node_modules/.bin/eslint --config apps/web-seo/eslint.config.mjs --max-warnings=0',
  ],
  'apps/web-seo/src/**/*.{ts,html,css}': ['./apps/web-seo/node_modules/.bin/prettier --check'],
};
