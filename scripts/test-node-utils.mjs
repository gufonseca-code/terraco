import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  ROOT_DIR,
  assertNoBinaryOrBase64,
  buildManifestLocalPathIndex,
  parseCliArgs,
  walkFiles,
} from './lib/node-utils.mjs';
import {
  ROOT_DIR as SCRIPT_UTILS_ROOT_DIR,
  parseCliArgs as scriptUtilsParseCliArgs,
} from './lib/script-utils.mjs';

describe('scripts/lib/node-utils.mjs', () => {
  it('imports only Node.js built-in modules', async () => {
    const source = await readFile(path.join(ROOT_DIR, 'scripts/lib/node-utils.mjs'), 'utf8');
    const imports = [...source.matchAll(/^\s*import\s+[\s\S]*?\s+from\s+['"]([^'"]+)['"];?/gm)].map(
      (match) => match[1],
    );
    assert.ok(imports.length > 0);
    for (const specifier of imports) {
      assert.ok(
        specifier.startsWith('node:'),
        `Expected node: built-in import, got "${specifier}"`,
      );
    }
  });

  it('exports ROOT_DIR and parseCliArgs and re-exports them from script-utils.mjs', () => {
    assert.ok(existsSync(path.join(ROOT_DIR, 'package.json')));
    assert.equal(SCRIPT_UTILS_ROOT_DIR, ROOT_DIR);
    assert.equal(scriptUtilsParseCliArgs, parseCliArgs);

    const parsed = parseCliArgs(['--dry-run', '--project', 'terraco-a5ff7'], {
      'dry-run': { type: 'boolean', default: false },
      project: { type: 'string' },
    });
    assert.equal(parsed['dry-run'], true);
    assert.equal(parsed.project, 'terraco-a5ff7');
  });

  describe('walkFiles', () => {
    it('recursively collects files and applies optional filter', async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'terraco-walk-'));
      try {
        await mkdir(path.join(tmpDir, 'nested/deep'), { recursive: true });
        await writeFile(path.join(tmpDir, 'a.ts'), 'export const a = 1;');
        await writeFile(path.join(tmpDir, 'nested/b.html'), '<div></div>');
        await writeFile(path.join(tmpDir, 'nested/deep/c.txt'), 'ignore');

        const allFiles = (await walkFiles(tmpDir)).sort();
        assert.equal(allFiles.length, 3);

        const filtered = (
          await walkFiles(tmpDir, { filter: (filePath) => /\.(ts|html)$/.test(filePath) })
        ).sort();
        assert.deepEqual(filtered, [path.join(tmpDir, 'a.ts'), path.join(tmpDir, 'nested/b.html')]);
      } finally {
        await rm(tmpDir, { recursive: true, force: true });
      }
    });

    it('throws on missing directory by default and returns [] when ignoreMissing is true', async () => {
      const missingDir = path.join(os.tmpdir(), `terraco-missing-${Date.now()}`);
      await assert.rejects(() => walkFiles(missingDir), { code: 'ENOENT' });
      const ignored = await walkFiles(missingDir, { ignoreMissing: true });
      assert.deepEqual(ignored, []);
    });
  });

  describe('assertNoBinaryOrBase64', () => {
    const payloadWithViolations = {
      title: 'Valid title',
      nested: {
        buf: Buffer.from('abc'),
        bytes: new Uint8Array([1, 2, 3]),
        items: ['ok', '  data:image/png;base64,iVBORw0KGgo=  '],
      },
    };

    it('collects all binary and base64 violations in error-collection mode (check-data-parity)', () => {
      const errors = [];
      assertNoBinaryOrBase64(payloadWithViolations, 'launch:prime-view', { errors });

      assert.deepEqual(errors, [
        'launch:prime-view.nested.buf: binary payload is forbidden',
        'launch:prime-view.nested.bytes: binary payload is forbidden',
        'launch:prime-view.nested.items[1]: base64 data URI is forbidden',
      ]);
    });

    it('throws immediately on the first violation in fail-fast mode (migrate-launches-to-firestore)', () => {
      const firestoreFormatters = {
        formatBinaryError: (p) => `Binary payload forbidden in Firestore at "${p}"`,
        formatBase64Error: (p) => `Base64 data URI forbidden in Firestore at "${p}"`,
      };

      assert.throws(
        () =>
          assertNoBinaryOrBase64(payloadWithViolations, 'launches/prime-view', firestoreFormatters),
        (err) =>
          err instanceof Error &&
          err.message ===
            'Binary payload forbidden in Firestore at "launches/prime-view.nested.buf"',
      );

      assert.throws(
        () =>
          assertNoBinaryOrBase64(
            { cover: 'data:image/webp;base64,UklGRh4=' },
            'launches/prime-view',
            firestoreFormatters,
          ),
        (err) =>
          err instanceof Error &&
          err.message === 'Base64 data URI forbidden in Firestore at "launches/prime-view.cover"',
      );
    });

    it('accepts clean nested payloads without errors', () => {
      const errors = [];
      const clean = {
        slug: 'prime-view',
        url: '/images/lancamentos/prime-view/cover.webp',
        tags: ['alto-padrao'],
        nullable: null,
        missing: undefined,
      };
      assertNoBinaryOrBase64(clean, 'launch:prime-view', { errors });
      assert.deepEqual(errors, []);
      assert.doesNotThrow(() => assertNoBinaryOrBase64(clean, 'launches/prime-view'));
    });
  });

  describe('buildManifestLocalPathIndex', () => {
    const sampleManifest = {
      launches: {
        'prime-view': {
          cover: {
            localPath: '/images/lancamentos/prime-view/cover.webp',
            publicUrl: 'https://example.com/cover.webp',
          },
          gallery: [
            {
              storagePath: 'launches/prime-view/images/fachada.webp',
              publicUrl: 'https://example.com/fachada.webp',
            },
            {
              localPath: '/images/lancamentos/prime-view/local-only.webp',
            },
          ],
          plantas: [
            {
              localPath: '/images/lancamentos/prime-view/planta-a.webp',
              publicUrl: 'https://example.com/planta-a.webp',
            },
          ],
        },
      },
      site: {
        hero: {
          localPath: '/images/hero.webp',
          publicUrl: 'https://example.com/hero.webp',
        },
      },
      og: {
        default: {
          localPath: '/images/og/default.jpg',
          publicUrl: 'https://example.com/og/default.jpg',
        },
        launches: {
          'prime-view': {
            localPath: '/images/og/lancamentos/prime-view.jpg',
          },
        },
        bairros: {
          savassi: {
            localPath: '/images/og/bairros/savassi.jpg',
            publicUrl: 'https://example.com/og/bairros/savassi.jpg',
          },
        },
      },
    };

    it('matches check-data-parity indexing options (includeSite, no requirePublicUrl, no storagePath fallback)', () => {
      const index = buildManifestLocalPathIndex(sampleManifest, {
        includeSite: true,
        requirePublicUrl: false,
        fallbackFromStoragePath: false,
      });

      assert.equal(index.has('/images/lancamentos/prime-view/cover.webp'), true);
      assert.equal(index.has('/images/lancamentos/prime-view/local-only.webp'), true);
      assert.equal(index.has('/images/lancamentos/prime-view/planta-a.webp'), true);
      assert.equal(index.has('/images/lancamentos/prime-view/fachada.webp'), false);
      assert.equal(index.has('/images/hero.webp'), true);
      assert.equal(index.has('/images/og/default.jpg'), true);
      assert.equal(index.has('/images/og/lancamentos/prime-view.jpg'), true);
      assert.equal(index.has('/images/og/bairros/savassi.jpg'), true);
    });

    it('matches migrate-launches-to-firestore indexing options (omit site, requirePublicUrl, fallbackFromStoragePath)', () => {
      const index = buildManifestLocalPathIndex(sampleManifest, {
        includeSite: false,
        requirePublicUrl: true,
        fallbackFromStoragePath: true,
      });

      assert.equal(index.has('/images/lancamentos/prime-view/cover.webp'), true);
      assert.equal(index.has('/images/lancamentos/prime-view/fachada.webp'), true);
      assert.equal(index.has('/images/lancamentos/prime-view/local-only.webp'), false);
      assert.equal(index.has('/images/lancamentos/prime-view/planta-a.webp'), true);
      assert.equal(index.has('/images/hero.webp'), false);
      assert.equal(index.has('/images/og/default.jpg'), true);
      assert.equal(index.has('/images/og/lancamentos/prime-view.jpg'), false);
      assert.equal(index.has('/images/og/bairros/savassi.jpg'), true);
    });
  });
});
