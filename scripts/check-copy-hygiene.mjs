#!/usr/bin/env node
/**
 * Enforces catalog copy hygiene across `apps/web-seo/src/app/core/lancamentos.data.ts`
 * and `apps/web-seo/src/app/core/bairros.data.ts`, blocking leaked internal notes,
 * brochure clichés, and repetitive neighborhood-guide templates.
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Exits 1 on any violation.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CATALOG_FILES = [
  'apps/web-seo/src/app/core/lancamentos.data.ts',
  'apps/web-seo/src/app/core/bairros.data.ts',
];

const CATALOG_BANNED_RULES = [
  {
    id: 'catalog-internal-note',
    pattern:
      /\b(?:conforme\s+book|nota\s+interna|uso\s+interno|revisar\s+antes|a\s+confirmar\s+internamente)\b/gi,
    reason: 'Internal reconciliation note must never appear in buyer-facing catalog copy.',
  },
  {
    id: 'catalog-cliche-essencial-viver-bem',
    pattern: /\bessencial\s+[eé]\s+viver\s+bem\b/gi,
    reason: 'Brochure cliché; use concrete, property-specific positioning.',
  },
  {
    id: 'catalog-cliche-no-coracao',
    pattern: /\bno\s+cora[çc][ãa]o\s+d[eao]\b/gi,
    reason: 'Brochure cliché; name the neighborhood or street context directly.',
  },
  {
    id: 'catalog-cliche-ponto-alto',
    pattern: /\bseu\s+novo\s+ponto\s+alto\b/gi,
    reason: 'Brochure cliché; state a concrete property attribute instead.',
  },
  {
    id: 'catalog-cliche-empreendimento-boutique',
    pattern: /\bempreendimento\s+boutique\b/gi,
    reason: 'Brochure cliché; describe the building scale factually.',
  },
  {
    id: 'catalog-cliche-estrategica',
    pattern: /\b(?:esquina|localiza[çc][ãa]o|posi[çc][ãa]o)\s+estrat[ée]gic[ao]\b/gi,
    reason: 'Brochure cliché; describe actual streets, corridors, or distances instead.',
  },
  {
    id: 'catalog-cliche-inteligente',
    pattern: /\b(?:aproveitamento|layouts?)\s+inteligentes?\b/gi,
    reason: 'Brochure cliché; describe the actual floor plan layout or rooms.',
  },
  {
    id: 'catalog-cliche-ecossistema-comercial',
    pattern: /\becossistema\s+comercial\s+consolidado\b/gi,
    reason: 'Corporate/brochure jargon; name concrete neighborhood shops and services.',
  },
  {
    id: 'catalog-cliche-transparencia-entrega',
    pattern: /\btranspar[êe]ncia\s+na\s+entrega\b/gi,
    reason: 'Self-congratulatory brochure phrasing; state delivery terms directly.',
  },
];

const BAIRROS_FILE = 'apps/web-seo/src/app/core/bairros.data.ts';
const BAIRRO_TEMPLATE_REPEAT_RULES = [
  {
    id: 'bairro-repeated-com-destaque-para',
    pattern: /\bcom\s+destaque\s+para\b/gi,
    maxPerFile: 1,
    reason: 'Repeated template phrasing across neighborhood guides; vary sentence structure.',
  },
];
const BAIRRO_PER_GUIDE_REPEAT_RULES = [
  {
    id: 'bairro-guide-repeated-estrategica',
    pattern: /\bestrat[ée]gic[ao]s?\b/gi,
    maxPerGuide: 1,
    reason: 'Excessive repetition of "estratégica/estratégico" within a single neighborhood guide.',
  },
  {
    id: 'bairro-guide-repeated-localizacao',
    pattern: /\b(?:localiza[çc][ãa]o|posi[çc][ãa]o)\b/gi,
    maxPerGuide: 2,
    reason:
      'Excessive repetition of "localização"/"posição" within a single neighborhood guide; vary phrasing.',
  },
];

function maskPreservingNewlines(text) {
  return text.replace(/[^\n]/g, ' ');
}

function stripComments(content) {
  return content
    .replace(/\/\*[\s\S]*?\*\//g, maskPreservingNewlines)
    .replace(
      /(^|[ \t])\/\/[^\n]*/gm,
      (match, prefix) => prefix + ' '.repeat(match.length - prefix.length),
    );
}

function lineNumberAt(content, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (content.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

function splitBairroGuideSections(strippedContent) {
  const slugMatches = [...strippedContent.matchAll(/\bslug:\s*['"]([a-z0-9-]+)['"]/g)];
  const sections = [];
  for (let i = 0; i < slugMatches.length; i += 1) {
    const start = slugMatches[i].index ?? 0;
    const end =
      i + 1 < slugMatches.length
        ? (slugMatches[i + 1].index ?? strippedContent.length)
        : strippedContent.length;
    sections.push({
      slug: slugMatches[i][1],
      startOffset: start,
      text: strippedContent.slice(start, end),
    });
  }
  return sections;
}

async function main() {
  const violations = [];

  for (const relativePath of CATALOG_FILES) {
    const fullPath = path.join(ROOT_DIR, relativePath);
    const raw = await readFile(fullPath, 'utf8');
    const stripped = stripComments(raw);

    for (const rule of CATALOG_BANNED_RULES) {
      const matches = [...stripped.matchAll(rule.pattern)];
      for (const match of matches) {
        const line = lineNumberAt(stripped, match.index ?? 0);
        const snippet = match[0].replace(/\s+/g, ' ');
        violations.push(`${relativePath}:${line} — "${snippet}" (${rule.id}: ${rule.reason})`);
      }
    }

    if (relativePath === BAIRROS_FILE) {
      for (const rule of BAIRRO_TEMPLATE_REPEAT_RULES) {
        const matches = [...stripped.matchAll(rule.pattern)];
        if (matches.length > rule.maxPerFile) {
          for (let idx = rule.maxPerFile; idx < matches.length; idx += 1) {
            const match = matches[idx];
            const line = lineNumberAt(stripped, match.index ?? 0);
            const snippet = match[0].replace(/\s+/g, ' ');
            violations.push(`${relativePath}:${line} — "${snippet}" (${rule.id}: ${rule.reason})`);
          }
        }
      }

      const guides = splitBairroGuideSections(stripped);
      for (const guide of guides) {
        for (const rule of BAIRRO_PER_GUIDE_REPEAT_RULES) {
          const matches = [...guide.text.matchAll(rule.pattern)];
          if (matches.length > rule.maxPerGuide) {
            for (let idx = rule.maxPerGuide; idx < matches.length; idx += 1) {
              const match = matches[idx];
              const line = lineNumberAt(stripped, guide.startOffset + (match.index ?? 0));
              const snippet = match[0].replace(/\s+/g, ' ');
              violations.push(
                `${relativePath}:${line} [bairro:${guide.slug}] — "${snippet}" (${rule.id}: ${rule.reason})`,
              );
            }
          }
        }
      }
    }
  }

  if (violations.length > 0) {
    console.error(`\nCatalog copy hygiene check FAILED with ${violations.length} violation(s):`);
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    `Catalog copy hygiene check PASSED (${CATALOG_FILES.length} catalog files scanned; zero violations).`,
  );
}

main().catch((err) => {
  console.error('Catalog copy hygiene check crashed:', err);
  process.exit(1);
});
