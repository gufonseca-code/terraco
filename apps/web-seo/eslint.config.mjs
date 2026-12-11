// @ts-check
import eslint from '@eslint/js';
import angular from 'angular-eslint';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const ARBITRARY_TAILWIND_HEX_RE = /[a-zA-Z0-9-]+-\[#[0-9a-fA-F]{3,8}\](?:\/[0-9]{1,3})?/g;

/**
 * Checks whether a TS string/template node is the inline `template` property of a decorator
 * (which is already linted as a virtual `.html` file via `angular.processInlineTemplates`).
 * @param {any} node
 */
function isInlineDecoratorTemplate(node) {
  let current = node?.parent;
  while (current) {
    if (
      current.type === 'Property' &&
      current.key?.type === 'Identifier' &&
      current.key.name === 'template' &&
      current.parent?.type === 'ObjectExpression' &&
      current.parent.parent?.type === 'CallExpression' &&
      current.parent.parent.parent?.type === 'Decorator'
    ) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/** @type {import('eslint').ESLint.Plugin} */
const terracoPlugin = {
  rules: {
    'no-arbitrary-tailwind-hex': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Disallow arbitrary Tailwind hex color utilities in templates and TypeScript class maps.',
        },
        schema: [],
        messages: {
          avoidArbitraryHex:
            'Avoid arbitrary Tailwind hex color utility "{{utility}}". Use a semantic theme token from apps/web-seo/src/styles.css instead.',
        },
      },
      create(context) {
        const filename = context.filename ?? '';

        if (filename.endsWith('.html')) {
          return {
            Program() {
              const lines = context.sourceCode.lines;
              for (let i = 0; i < lines.length; i += 1) {
                const line = lines[i];
                ARBITRARY_TAILWIND_HEX_RE.lastIndex = 0;
                let match;
                while ((match = ARBITRARY_TAILWIND_HEX_RE.exec(line)) !== null) {
                  context.report({
                    loc: {
                      start: { line: i + 1, column: match.index },
                      end: { line: i + 1, column: match.index + match[0].length },
                    },
                    messageId: 'avoidArbitraryHex',
                    data: { utility: match[0] },
                  });
                }
              }
            },
          };
        }

        /** @param {any} node @param {string} rawText */
        function checkText(node, rawText) {
          if (isInlineDecoratorTemplate(node)) {
            return;
          }
          ARBITRARY_TAILWIND_HEX_RE.lastIndex = 0;
          let match;
          while ((match = ARBITRARY_TAILWIND_HEX_RE.exec(rawText)) !== null) {
            context.report({
              node,
              messageId: 'avoidArbitraryHex',
              data: { utility: match[0] },
            });
          }
        }

        return {
          Literal(node) {
            if (typeof node.value === 'string') {
              checkText(node, node.value);
            }
          },
          TemplateElement(node) {
            if (typeof node.value?.raw === 'string') {
              checkText(node, node.value.raw);
            }
          },
        };
      },
    },
  },
};

export default defineConfig(
  {
    ignores: ['dist/**', '.angular/**', 'coverage/**'],
  },
  {
    files: ['eslint.config.mjs'],
    extends: [eslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
    },
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...tseslint.configs.stylistic,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    plugins: {
      terraco: terracoPlugin,
    },
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
      '@angular-eslint/no-input-rename': 'off',
      '@typescript-eslint/no-empty-function': 'error',
      '@typescript-eslint/prefer-for-of': 'error',
      'terraco/no-arbitrary-tailwind-hex': 'error',
    },
  },
  {
    files: ['**/*.spec.ts'],
    rules: {
      'terraco/no-arbitrary-tailwind-hex': 'off',
    },
  },
  {
    files: ['src/app/components/**/*.ts', 'src/app/pages/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'max-lines': ['warn', { max: 350, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    plugins: {
      terraco: terracoPlugin,
    },
    rules: {
      '@angular-eslint/template/click-events-have-key-events': 'error',
      '@angular-eslint/template/interactive-supports-focus': 'error',
      'terraco/no-arbitrary-tailwind-hex': 'error',
    },
  },
);
