import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { routes } from './app.routes';

const currentDir = dirname(fileURLToPath(import.meta.url));

function readAppFile(relativePath: string): string {
  return readFileSync(resolve(currentDir, relativePath), 'utf8');
}

describe('app.routes lazy-loading boundaries', () => {
  it('isolates home, comparar, lancamentos, and bairros behind loadChildren with pathMatch full on root', () => {
    const homeRoute = routes.find((route) => route.path === '');
    expect(homeRoute?.pathMatch).toBe('full');
    expect(typeof homeRoute?.loadChildren).toBe('function');
    expect(homeRoute?.resolve).toBeUndefined();

    for (const path of ['comparar', 'lancamentos', 'bairros']) {
      const route = routes.find((item) => item.path === path);
      expect(typeof route?.loadChildren).toBe('function');
      expect(route?.resolve).toBeUndefined();
    }
  });

  it('does not statically import launch or neighborhood resolvers/services in app.routes.ts', () => {
    const source = readAppFile('app.routes.ts');
    expect(source).not.toMatch(
      /import\s+(?!type\b)[^;]*?from\s+['"]\.\/core\/(?:lancamentos\.(?:resolvers|service|helpers)|bairros\.(?:resolvers|service))['"]/,
    );
  });

  it('does not statically import catalog services or the core barrel in root app shell files', () => {
    const appSource = readAppFile('app.ts');
    expect(appSource).not.toMatch(
      /import\s+(?!type\b)[^;]*?from\s+['"]\.\/core\/(?:lancamentos\.(?:resolvers|service|helpers)|bairros\.(?:resolvers|service)|favorites\.service)['"]/,
    );
    expect(appSource).not.toMatch(/import\s+(?!type\b)[^;]*?from\s+['"]\.\/core['"]/);

    const snackbarSource = readAppFile('components/shared/snackbar.component.ts');
    expect(snackbarSource).not.toMatch(/import\s+(?!type\b)[^;]*?from\s+['"]\.\.\/\.\.\/core['"]/);
  });
});
