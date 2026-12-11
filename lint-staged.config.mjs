import path from 'node:path';

const WEB_SEO_DIR = path.resolve('apps/web-seo');

/**
 * Wraps a file path in POSIX single quotes for safe shell execution.
 * @param {string} filePath
 */
function quote(filePath) {
  return `'${filePath.replace(/'/g, "'\\''")}'`;
}

/**
 * Converts repo-root or absolute paths to paths relative to `apps/web-seo`.
 * @param {string[]} files
 */
function toWebSeoRelative(files) {
  return files.map((file) => path.relative(WEB_SEO_DIR, path.resolve(file)));
}

/**
 * Runs root ESLint (strict zero warnings) and Prettier check on staged files.
 * @param {string[]} files
 */
function rootLintAndFormat(files) {
  const quoted = files.map(quote).join(' ');
  return [`eslint --max-warnings=0 ${quoted}`, `prettier --check ${quoted}`];
}

/**
 * Runs Angular workspace ESLint (with `cwd: 'apps/web-seo'`) and Prettier check on staged files.
 * @param {string[]} files
 */
function webSeoLintAndFormat(files) {
  const webSeoFiles = toWebSeoRelative(files).map(quote).join(' ');
  const rootFiles = files.map(quote).join(' ');
  return [
    `node -e "import('node:child_process').then(({spawnSync})=>{const r=spawnSync(process.execPath,['node_modules/eslint/bin/eslint.js','--max-warnings=0',...process.argv.slice(1)],{cwd:'apps/web-seo',stdio:'inherit'});process.exit(r.status??1);})" ${webSeoFiles}`,
    `prettier --check ${rootFiles}`,
  ];
}

/**
 * Runs Prettier check on staged files (respects `.prettierignore`).
 * @param {string[]} files
 */
function prettierCheck(files) {
  const quoted = files.map(quote).join(' ');
  return [`prettier --check ${quoted}`];
}

export default {
  'scripts/**/*.{mjs,ts}': rootLintAndFormat,
  'e2e/**/*.ts': rootLintAndFormat,
  'playwright.config.ts': rootLintAndFormat,
  'eslint.config.mjs': rootLintAndFormat,
  'lint-staged.config.mjs': rootLintAndFormat,
  'apps/web-seo/src/**/*.{ts,html}': webSeoLintAndFormat,
  'apps/web-seo/eslint.config.mjs': webSeoLintAndFormat,
  'apps/web-seo/src/**/*.css': prettierCheck,
  '**/*.json': prettierCheck,
  '.github/**/*.yml': prettierCheck,
};
