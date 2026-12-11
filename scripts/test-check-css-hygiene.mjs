import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  findLightSurfaceBackdropBlurs,
  findWideTrackedUppercaseLabels,
} from './check-css-hygiene.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('scripts/check-css-hygiene.mjs template style rules', () => {
  const sampleHtmlPath = path.join(ROOT_DIR, 'apps/web-seo/src/app/sample.component.html');
  const sampleTsPath = path.join(ROOT_DIR, 'apps/web-seo/src/app/sample.component.ts');

  describe('findWideTrackedUppercaseLabels', () => {
    it('flags uppercase paired with tracking-wide, tracking-wider, or tracking-widest', () => {
      const html = `
        <p class="type-ui-micro font-medium tracking-wider text-brand uppercase">Comparativo</p>
        <p class="type-ui-meta uppercase tracking-widest text-ink-muted">Instabilidade</p>
        <span class="type-ui-micro uppercase tracking-wide text-ink-muted">Filtro</span>
      `;
      const violations = findWideTrackedUppercaseLabels(sampleHtmlPath, html);
      assert.equal(violations.length, 3);
      assert.deepEqual(
        violations.map((v) => v.tracking),
        ['tracking-wider', 'tracking-widest', 'tracking-wide'],
      );
    });

    it('flags wide-tracked uppercase inside TS class bindings and template literals', () => {
      const ts = `
        @Component({
          template: \`<p class="type-ui-meta uppercase tracking-widest text-ink-muted">Erro</p>\`,
        })
        export class SampleComponent {
          readonly cls = 'type-ui-micro uppercase tracking-wider text-brand';
        }
      `;
      const violations = findWideTrackedUppercaseLabels(sampleTsPath, ts);
      assert.equal(violations.length, 2);
    });

    it('allows calm sentence-case eyebrows and labels without wide-tracked uppercase', () => {
      const html = `
        <p class="type-ui-micro font-medium text-brand">Comparativo lado a lado</p>
        <p class="type-ui-meta text-ink-muted">Instabilidade temporária</p>
        <span class="type-ui-micro block text-ink-muted">A partir de</span>
      `;
      assert.deepEqual(findWideTrackedUppercaseLabels(sampleHtmlPath, html), []);
    });
  });

  describe('findLightSurfaceBackdropBlurs', () => {
    it('flags backdrop-blur paired with light chrome surface tokens', () => {
      const ts = `
        @Component({
          host: {
            class: 'sticky top-0 border-b border-border-subtle bg-canvas/95 backdrop-blur-md',
          },
          template: \`
            <header [class]="scrolled ? 'bg-canvas/90 backdrop-blur-md border-b' : 'bg-canvas'">
              <aside class="bg-elevated/95 shadow-floating backdrop-blur-md"></aside>
              <button class="bg-surface-container-lowest/95 shadow-card backdrop-blur-sm"></button>
              <div class="bg-surface backdrop-blur"></div>
            </header>
          \`,
        })
        export class SampleChromeComponent {}
      `;
      const violations = findLightSurfaceBackdropBlurs(sampleTsPath, ts);
      assert.equal(violations.length, 5);
      assert.deepEqual(
        violations.map((v) => `${v.surface}+${v.blur}`),
        [
          'bg-elevated/95+backdrop-blur-md',
          'bg-surface-container-lowest/95+backdrop-blur-sm',
          'bg-surface+backdrop-blur',
          'bg-canvas/95+backdrop-blur-md',
          'bg-canvas/90+backdrop-blur-md',
        ],
      );
    });

    it('allows solid opaque light chrome and preserves dark bg-ink overlays with backdrop-blur', () => {
      const html = `
        <header class="border-b border-border-subtle bg-canvas"></header>
        <aside class="border border-border-subtle bg-elevated shadow-floating"></aside>
        <button class="border border-border-subtle bg-surface-container-lowest shadow-card"></button>
        <div class="bg-ink/75 shadow-floating backdrop-blur-md"></div>
        <div class="bg-ink/80 shadow-floating backdrop-blur-md"></div>
        <p class="bg-ink/90 text-ink-inverse shadow-floating backdrop-blur-sm"></p>
        <div class="bg-canvas backdrop-blur-none"></div>
      `;
      assert.deepEqual(findLightSurfaceBackdropBlurs(sampleHtmlPath, html), []);
    });
  });
});
