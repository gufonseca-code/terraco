#!/usr/bin/env node
/**
 * Enforces copy hygiene across non-test `.ts` and `.html` files in
 * `apps/web-seo/src/app/`, catching banned meta-UX self-commentary,
 * unallowlisted anti-friction boilerplate, and duplicate concierge slogans
 * across multiline strings.
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Exits 1 on any violation.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_DIR = path.join(ROOT_DIR, 'apps/web-seo/src/app');

const BANNED_RULES = [
  {
    id: 'meta-ux-poluir-tela',
    pattern: /\bsem\s+poluir\s+a\s+tela\b/gi,
    reason: 'Meta-UX self-commentary; describe property or condominium features instead.',
  },
  {
    id: 'meta-ux-um-toque',
    pattern: /\bem\s+1\s+toque\b/gi,
    reason: 'Meta-UX interaction jargon; describe the user action directly.',
  },
  {
    id: 'sem-cadastro',
    pattern: /\b(?:sem|nem)\s+cadastro\b/gi,
    reason: 'Repetitive anti-friction boilerplate; use concrete property copy.',
  },
  {
    id: 'sem-formulario',
    pattern: /\b(?:sem|nem)\s+formul[aá]rio(?:\s+longo)?\b/gi,
    reason: 'Repetitive anti-friction boilerplate; use concrete property copy.',
  },
  {
    id: 'sem-compromisso',
    pattern: /\b(?:sem|nem)\s+compromisso\b/gi,
    reason: 'Repetitive anti-friction boilerplate; use concrete property copy.',
  },
  {
    id: 'sem-burocracia',
    pattern: /\bsem\s+burocracia\b/gi,
    reason: 'Reserved for hero brand positioning (branding/DESIGN.md).',
  },
  {
    id: 'sem-robo',
    pattern: /\bsem\s+rob[ôo]\b/gi,
    reason: 'Stacked negation boilerplate; describe human WhatsApp support affirmatively.',
  },
  {
    id: 'sem-repasse',
    pattern: /\bsem\s+repass(?:e|ar)\b/gi,
    reason: 'Stacked negation boilerplate; describe direct WhatsApp support affirmatively.',
  },
  {
    id: 'sem-ligacao',
    pattern: /\b(?:sem|nem)\s+liga[çc](?:[ãa]o|[õo]es)\b/gi,
    reason: 'Stacked negation boilerplate; use calm, direct copy.',
  },
  {
    id: 'ligacoes-indesejadas',
    pattern: /\bliga[çc][õo]es\s+indesejadas\b/gi,
    reason: 'Defensive anti-friction boilerplate; use calm, direct copy.',
  },
  {
    id: 'sem-spam',
    pattern: /\b(?:sem|nem)\s+spam\b/gi,
    reason: 'Defensive anti-friction boilerplate; use calm, direct copy.',
  },
];

const DUPLICATE_SLOGAN_RULE = {
  id: 'duplicate-atendimento-humano',
  pattern: /\batendimento\s+humano\s+em\s+bh\b/gi,
  maxPerFile: 1,
  reason: 'Duplicate concierge slogan in the same file; state human support at most once.',
};

/**
 * Explicit, documented exceptions aligned with branding/DESIGN.md and direct
 * factual FAQ answers:
 * - `hero-search.component.ts`: Main hero brand headline ("Seu próximo canto, sem burocracia.").
 * - `site.config.ts`: WhatsApp channel metadata description ("Atendimento direto e sem burocracia").
 * - `launch-journey.data.ts`: Direct factual answers when the user explicitly asks
 *   whether a visit requires commitment ("A visita tem algum compromisso?") or
 *   whether registration is required ("Preciso fazer cadastro?").
 */
const ALLOWLIST = [
  {
    relativePath: 'apps/web-seo/src/app/components/hero/hero-search.component.ts',
    ruleId: 'sem-burocracia',
    maxOccurrences: 1,
  },
  {
    relativePath: 'apps/web-seo/src/app/core/site.config.ts',
    ruleId: 'sem-burocracia',
    maxOccurrences: 1,
  },
  {
    relativePath: 'apps/web-seo/src/app/core/launch-journey.data.ts',
    ruleId: 'sem-compromisso',
    maxOccurrences: 1,
  },
  {
    relativePath: 'apps/web-seo/src/app/core/launch-journey.data.ts',
    ruleId: 'sem-formulario',
    maxOccurrences: 1,
  },
];

async function collectSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(fullPath)));
    } else if (/\.(html|ts)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

function maskPreservingNewlines(text) {
  return text.replace(/[^\n]/g, ' ');
}

function stripComments(content, ext) {
  if (ext === '.html') {
    return content.replace(/<!--[\s\S]*?-->/g, maskPreservingNewlines);
  }
  return content
    .replace(/<!--[\s\S]*?-->/g, maskPreservingNewlines)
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

function getAllowedCount(relativePath, ruleId) {
  const entry = ALLOWLIST.find(
    (item) => item.relativePath === relativePath && item.ruleId === ruleId,
  );
  return entry ? entry.maxOccurrences : 0;
}

async function main() {
  const files = (await collectSourceFiles(APP_DIR)).sort();
  const violations = [];

  for (const fullPath of files) {
    const relativePath = path.relative(ROOT_DIR, fullPath).split(path.sep).join('/');
    const raw = await readFile(fullPath, 'utf8');
    const stripped = stripComments(raw, path.extname(fullPath));

    for (const rule of BANNED_RULES) {
      const matches = [...stripped.matchAll(rule.pattern)];
      const allowed = getAllowedCount(relativePath, rule.id);
      if (matches.length <= allowed) {
        continue;
      }

      for (let idx = allowed; idx < matches.length; idx += 1) {
        const match = matches[idx];
        const line = lineNumberAt(stripped, match.index ?? 0);
        const snippet = match[0].replace(/\s+/g, ' ');
        violations.push(`${relativePath}:${line} — "${snippet}" (${rule.id}: ${rule.reason})`);
      }
    }

    const sloganMatches = [...stripped.matchAll(DUPLICATE_SLOGAN_RULE.pattern)];
    if (sloganMatches.length > DUPLICATE_SLOGAN_RULE.maxPerFile) {
      for (let idx = DUPLICATE_SLOGAN_RULE.maxPerFile; idx < sloganMatches.length; idx += 1) {
        const match = sloganMatches[idx];
        const line = lineNumberAt(stripped, match.index ?? 0);
        const snippet = match[0].replace(/\s+/g, ' ');
        violations.push(
          `${relativePath}:${line} — "${snippet}" (${DUPLICATE_SLOGAN_RULE.id}: ${DUPLICATE_SLOGAN_RULE.reason})`,
        );
      }
    }
  }

  if (violations.length > 0) {
    console.error(`\nCopy hygiene check FAILED with ${violations.length} violation(s):`);
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    `Copy hygiene check PASSED (${files.length} files scanned; zero unallowlisted meta-UX or anti-friction boilerplate phrases).`,
  );
}

main().catch((err) => {
  console.error('Copy hygiene check crashed:', err);
  process.exit(1);
});
