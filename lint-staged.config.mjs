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

export default {
  'scripts/**/*.{mjs,ts}': (files) => {
    const quoted = files.map(quote).join(' ');
    return [`eslint --max-warnings=0 ${quoted}`, `prettier --check ${quoted}`];
  },
  'e2e/**/*.ts': (files) => {
    const quoted = files.map(quote).join(' ');
    return [`eslint --max-warnings=0 ${quoted}`, `prettier --check ${quoted}`];
  },
  'playwright.config.ts': (files) => {
    const quoted = files.map(quote).join(' ');
    return [`eslint --max-warnings=0 ${quoted}`, `prettier --check ${quoted}`];
  },
  'apps/web-seo/src/**/*.{ts,html}': (files) => {
    const webSeoFiles = toWebSeoRelative(files).map(quote).join(' ');
    const rootFiles = files.map(quote).join(' ');
    return [
      `node -e "import('node:child_process').then(({spawnSync})=>{const r=spawnSync(process.execPath,['node_modules/eslint/bin/eslint.js','--max-warnings=0',...process.argv.slice(1)],{cwd:'apps/web-seo',stdio:'inherit'});process.exit(r.status??1);})" ${webSeoFiles}`,
      `prettier --check ${rootFiles}`,
    ];
  },
  'apps/web-seo/src/**/*.css': (files) => {
    const quoted = files.map(quote).join(' ');
    return [`prettier --check ${quoted}`];
  },
};
