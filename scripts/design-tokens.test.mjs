import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { buildDesignTokens, generateDesignTokenOutputs } from './build-design-tokens.mjs';
import {
  checkGeneratedTokenParity,
  runAllDesignTokenChecks,
  scanSourceForTokenOverrides,
} from './check-design-tokens.mjs';

describe('design token pipeline and CI guardrails', () => {
  it('generates deterministic tokens.css and theme.generated.css outputs', () => {
    const first = generateDesignTokenOutputs();
    const second = generateDesignTokenOutputs();

    assert.equal(first.tokensCss, second.tokensCss);
    assert.equal(first.themeCss, second.themeCss);
    assert.match(first.tokensCss, /--terraco-surface-hover:\s*#EAE3D5;/);
    assert.match(first.tokensCss, /--radius-morph-active:\s*14px;/);
    assert.match(first.tokensCss, /--radius-card:\s*20px;/);
    assert.match(first.tokensCss, /--shadow-leaf:\s*0 10px 24px -8px rgba\(31, 111, 80, 0\.3\);/);
    assert.match(first.themeCss, /@theme inline \{/);
    assert.match(first.themeCss, /--color-surface-hover:\s*var\(--terraco-surface-hover\);/);
    assert.match(first.themeCss, /--text-ui-meta:\s*0\.8125rem;/);
    assert.match(first.themeCss, /--text-ui-2xs:\s*0\.625rem;/);
    assert.match(first.themeCss, /--radius-card:\s*var\(--radius-card\);/);
  });

  it('detects out-of-date generated token files', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'terraco-tokens-'));
    try {
      const tokensCssPath = join(tempDir, 'tokens.css');
      const themeCssPath = join(tempDir, 'theme.generated.css');
      buildDesignTokens({ tokensCssPath, themeCssPath });

      assert.deepEqual(checkGeneratedTokenParity({ tokensCssPath, themeCssPath }), []);

      writeFileSync(tokensCssPath, '/* stale */\n', 'utf8');
      const errors = checkGeneratedTokenParity({ tokensCssPath, themeCssPath });
      assert.equal(errors.length, 1);
      assert.match(errors[0], /out of date/i);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('flags raw hex, pixel radius, and pixel font-size classes unless explicitly allowlisted', () => {
    const source = [
      '<div class="bg-[#FAF8F4] rounded-[20px] text-[14px]">bad</div>',
      '<!-- design-token-allow: inline SVG illustration accent -->',
      '<svg class="fill-[#1F6F50]"></svg>',
      '<span class="text-[#1C1B19]">bad2</span>',
      '<div class="bg-canvas rounded-card text-ui-label">good</div>',
    ].join('\n');

    const violations = scanSourceForTokenOverrides(source, 'sample.component.ts');
    assert.equal(violations.length, 4);
    assert.deepEqual(
      violations.map((v) => v.rule),
      ['arbitrary-hex', 'pixel-radius', 'pixel-font-size', 'arbitrary-hex'],
    );
  });

  it('passes all repository design token parity and override checks', () => {
    const result = runAllDesignTokenChecks();
    assert.deepEqual(result.parityErrors, []);
    assert.deepEqual(result.stylesViolations, []);
    assert.deepEqual(result.uiViolations, []);
    assert.equal(result.ok, true);
  });
});
