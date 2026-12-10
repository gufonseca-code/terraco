#!/usr/bin/env node
/**
 * Unified semantic content parity gate for Terraço.
 *
 * Orchestrates fast, deterministic semantic checks across:
 *   1. AI discovery manifests (`ard.json`, `ai-catalog.json`, `llms.txt`) vs.
 *      `webmcp.providers.ts` and catalog slugs (`LANCAMENTOS`, `BAIRROS_BH`).
 *   2. Repository documentation (`README.md`) vs. `e2e/` specs, `app.config.ts`
 *      router features, `app.routes.server.ts` routes, and `not-found.page.ts`.
 *
 * Exits 1 on any parity violation.
 */

import { runDiscoveryParityCheck } from './check-discovery-parity.mjs';
import { runDocsParityCheck } from './check-docs-parity.mjs';

async function main() {
  const startedAt = Date.now();
  const [discovery, docs] = await Promise.all([runDiscoveryParityCheck(), runDocsParityCheck()]);

  const allErrors = [
    ...discovery.errors.map((err) => `[discovery] ${err}`),
    ...docs.errors.map((err) => `[docs] ${err}`),
  ];

  const elapsedMs = Date.now() - startedAt;

  if (allErrors.length > 0) {
    console.error(
      `\nContent parity check FAILED with ${allErrors.length} error(s) in ${elapsedMs}ms:`,
    );
    for (const err of allErrors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Content parity check PASSED in ${elapsedMs}ms (${discovery.summary}; ${docs.summary}).`,
  );
}

main().catch((err) => {
  console.error('Content parity check crashed:', err);
  process.exit(1);
});
