#!/usr/bin/env node
/**
 * Runs `npm --prefix apps/web-seo audit --audit-level=high --json` and enforces
 * a blocking high/critical audit check with a strict, temporary allowlist for
 * the two documented `@grpc/grpc-js` advisories pinned via `firebase`:
 *   - GHSA-m9gg-hp2v-232j
 *   - GHSA-f596-whhp-79r4
 *
 * Fails closed on any other high/critical advisory, invalid JSON, malformed
 * report structure, or npm error payload.
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 *
 * Usage:
 *   node scripts/check-web-seo-audit.mjs
 *   node scripts/check-web-seo-audit.mjs --root
 *   node scripts/check-web-seo-audit.mjs --report /path/to/audit.json
 */

import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const BLOCKING_SEVERITIES = new Set(['high', 'critical']);
const GHSA_REGEX = /\b(GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})\b/i;

export const ALLOWLISTED_ADVISORIES = Object.freeze([
  {
    packageName: '@grpc/grpc-js',
    ghsaId: 'GHSA-m9gg-hp2v-232j',
    reason: 'Pinned via firebase@13.4.0 in apps/web-seo/package-lock.json',
  },
  {
    packageName: '@grpc/grpc-js',
    ghsaId: 'GHSA-f596-whhp-79r4',
    reason: 'Pinned via firebase@13.4.0 in apps/web-seo/package-lock.json',
  },
]);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Extracts a GitHub Security Advisory ID (GHSA-xxxx-xxxx-xxxx) from an npm audit
 * `via` advisory object, returning null if none is present.
 */
export function extractGhsaId(advisory) {
  if (!isPlainObject(advisory)) {
    return null;
  }
  const candidates = [advisory.url, advisory.title, advisory.source];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') {
      continue;
    }
    const match = candidate.match(GHSA_REGEX);
    if (match) {
      return match[1];
    }
  }
  return null;
}

function findAllowlistEntry(packageName, advisoryName, ghsaId) {
  if (!ghsaId) {
    return null;
  }
  const normalizedGhsa = ghsaId.toLowerCase();
  return (
    ALLOWLISTED_ADVISORIES.find(
      (entry) =>
        entry.packageName === packageName &&
        (advisoryName === undefined || advisoryName === entry.packageName) &&
        entry.ghsaId.toLowerCase() === normalizedGhsa,
    ) ?? null
  );
}

/**
 * Parses raw stdout from `npm audit --json`. Throws on empty or invalid JSON.
 */
export function parseAuditJson(rawOutput) {
  if (typeof rawOutput !== 'string' || rawOutput.trim() === '') {
    throw new Error('npm audit returned empty output.');
  }
  try {
    return JSON.parse(rawOutput);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`npm audit returned invalid JSON: ${message}`, { cause: err });
  }
}

/**
 * Evaluates a parsed `npm audit --json` report against the strict allowlist.
 *
 * Returns:
 *   {
 *     ok: boolean,
 *     errors: string[],
 *     allowlistedMatches: Array<{ packageName: string, ghsaId: string, severity: string, title: string }>,
 *     missingAllowlisted: Array<{ packageName: string, ghsaId: string, reason: string }>,
 *   }
 */
export function evaluateAuditReport(report, { exitStatus = 0 } = {}) {
  const errors = [];
  const allowlistedMatches = [];
  const seenAllowlistedIds = new Set();

  if (!isPlainObject(report)) {
    return {
      ok: false,
      errors: ['npm audit report is not a JSON object.'],
      allowlistedMatches,
      missingAllowlisted: [...ALLOWLISTED_ADVISORIES],
    };
  }

  if (report.error) {
    const code = isPlainObject(report.error) && report.error.code ? report.error.code : 'UNKNOWN';
    const summary =
      isPlainObject(report.error) && report.error.summary
        ? report.error.summary
        : String(report.error);
    return {
      ok: false,
      errors: [`npm audit returned an error payload (${code}): ${summary}`],
      allowlistedMatches,
      missingAllowlisted: [...ALLOWLISTED_ADVISORIES],
    };
  }

  if (!isPlainObject(report.vulnerabilities)) {
    return {
      ok: false,
      errors: ['npm audit report is missing a valid "vulnerabilities" object.'],
      allowlistedMatches,
      missingAllowlisted: [...ALLOWLISTED_ADVISORIES],
    };
  }

  const vulnEntries = Object.entries(report.vulnerabilities);
  let sawBlockingVulnerabilityEntry = false;
  let sawBlockingAdvisoryObject = false;

  for (const [pkgName, vuln] of vulnEntries) {
    if (!isPlainObject(vuln)) {
      errors.push(`Malformed vulnerability entry for "${pkgName}".`);
      continue;
    }

    const vulnSeverity = typeof vuln.severity === 'string' ? vuln.severity.toLowerCase() : '';
    if (BLOCKING_SEVERITIES.has(vulnSeverity)) {
      sawBlockingVulnerabilityEntry = true;
    }

    if (!Array.isArray(vuln.via)) {
      if (BLOCKING_SEVERITIES.has(vulnSeverity)) {
        errors.push(`High/critical vulnerability "${pkgName}" is missing a valid "via" array.`);
      }
      continue;
    }

    for (const viaEntry of vuln.via) {
      // String entries reference transitive dependency names; the root package
      // entry in `report.vulnerabilities` holds the advisory objects.
      if (typeof viaEntry === 'string') {
        continue;
      }

      if (!isPlainObject(viaEntry)) {
        errors.push(`Malformed "via" entry in vulnerability "${pkgName}".`);
        continue;
      }

      const advisorySeverity =
        typeof viaEntry.severity === 'string' ? viaEntry.severity.toLowerCase() : vulnSeverity;
      const advisoryName = typeof viaEntry.name === 'string' ? viaEntry.name : undefined;
      const ghsaId = extractGhsaId(viaEntry);
      const allowlistEntry = findAllowlistEntry(pkgName, advisoryName, ghsaId);

      if (allowlistEntry) {
        seenAllowlistedIds.add(allowlistEntry.ghsaId.toLowerCase());
        allowlistedMatches.push({
          packageName: pkgName,
          ghsaId: allowlistEntry.ghsaId,
          severity: advisorySeverity || 'unknown',
          title: typeof viaEntry.title === 'string' ? viaEntry.title : '(no title)',
        });
      }

      if (BLOCKING_SEVERITIES.has(advisorySeverity)) {
        sawBlockingAdvisoryObject = true;
        if (!allowlistEntry) {
          const idLabel = ghsaId ?? viaEntry.url ?? `source:${viaEntry.source ?? 'unknown'}`;
          const title = typeof viaEntry.title === 'string' ? viaEntry.title : 'Untitled advisory';
          errors.push(
            `Unallowlisted ${advisorySeverity} advisory on "${advisoryName ?? pkgName}" (${idLabel}): ${title}`,
          );
        }
      }
    }
  }

  const metaVulns = isPlainObject(report.metadata?.vulnerabilities)
    ? report.metadata.vulnerabilities
    : null;
  const metaBlockingCount =
    (typeof metaVulns?.high === 'number' ? metaVulns.high : 0) +
    (typeof metaVulns?.critical === 'number' ? metaVulns.critical : 0);

  if ((sawBlockingVulnerabilityEntry || metaBlockingCount > 0) && !sawBlockingAdvisoryObject) {
    errors.push(
      'npm audit reported high/critical vulnerabilities, but no high/critical advisory objects were found in vulnerabilities[*].via.',
    );
  }

  if (exitStatus !== 0 && vulnEntries.length === 0 && errors.length === 0) {
    errors.push(
      `npm audit exited with code ${exitStatus} without reporting any vulnerabilities (possible registry or CLI error).`,
    );
  }

  const missingAllowlisted = ALLOWLISTED_ADVISORIES.filter(
    (entry) => !seenAllowlistedIds.has(entry.ghsaId.toLowerCase()),
  );

  return {
    ok: errors.length === 0,
    errors,
    allowlistedMatches,
    missingAllowlisted,
  };
}

function parseCliFlags(argv) {
  let reportPath = null;
  let root = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') {
      root = true;
      continue;
    }
    if (arg === '--report') {
      const next = argv[i + 1];
      if (!next) {
        throw new Error('--report requires a file path argument.');
      }
      reportPath = next;
      i += 1;
      continue;
    }
    if (arg.startsWith('--report=')) {
      const value = arg.slice('--report='.length);
      if (!value) {
        throw new Error('--report requires a file path argument.');
      }
      reportPath = value;
    }
  }
  return { reportPath, root };
}

function runNpmAudit({ root = false } = {}) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const args = root
    ? ['audit', '--audit-level=high', '--json']
    : ['--prefix', 'apps/web-seo', 'audit', '--audit-level=high', '--json'];
  const result = spawnSync(npmCmd, args, {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });

  if (result.error) {
    throw new Error(`Failed to run npm audit: ${result.error.message}`);
  }
  if (result.signal) {
    throw new Error(`npm audit terminated by signal ${result.signal}`);
  }

  return {
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    status: result.status ?? 1,
  };
}

async function main() {
  const { reportPath, root } = parseCliFlags(process.argv.slice(2));
  const scopeLabel = root ? 'root' : 'web-seo';
  const targetDirLabel = root ? 'root' : 'apps/web-seo';
  const plainAuditCmd = root
    ? 'npm audit --audit-level=high'
    : 'npm --prefix apps/web-seo audit --audit-level=high';
  let rawJson;
  let exitStatus = 0;
  let stderr = '';

  if (reportPath) {
    rawJson = await readFile(reportPath, 'utf8');
  } else {
    const auditRun = runNpmAudit({ root });
    rawJson = auditRun.stdout;
    exitStatus = auditRun.status;
    stderr = auditRun.stderr.trim();
  }

  let report;
  try {
    report = parseAuditJson(rawJson);
  } catch (err) {
    console.error(
      `${scopeLabel} security audit FAILED: ${err instanceof Error ? err.message : err}`,
    );
    if (stderr) {
      console.error(`npm audit stderr:\n${stderr}`);
    }
    process.exit(1);
  }

  const evaluation = evaluateAuditReport(report, { exitStatus });

  if (!evaluation.ok) {
    console.error(
      `${scopeLabel} security audit FAILED with ${evaluation.errors.length} blocking issue(s):`,
    );
    for (const error of evaluation.errors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }

  if (evaluation.allowlistedMatches.length > 0) {
    console.log(
      `${scopeLabel} security audit PASSED (0 unallowlisted high/critical advisories; ${evaluation.allowlistedMatches.length} allowlisted @grpc/grpc-js advisory entry/entries present):`,
    );
    for (const match of evaluation.allowlistedMatches) {
      console.log(`  - [allowlisted] ${match.packageName} ${match.ghsaId} (${match.severity})`);
    }
  } else {
    console.log(`${scopeLabel} security audit PASSED (0 high/critical advisories).`);
  }

  if (evaluation.missingAllowlisted.length === ALLOWLISTED_ADVISORIES.length) {
    console.log(
      `NOTICE: All allowlisted @grpc/grpc-js advisories (GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4) are no longer present in ${targetDirLabel}. Remove the allowlist in scripts/check-web-seo-audit.mjs and switch CI to plain \`${plainAuditCmd}\`.`,
    );
  } else if (evaluation.missingAllowlisted.length > 0) {
    const ids = evaluation.missingAllowlisted.map((entry) => entry.ghsaId).join(', ');
    console.log(
      `NOTICE: Allowlisted advisory/advisories no longer present in ${targetDirLabel} (${ids}). Consider pruning scripts/check-web-seo-audit.mjs.`,
    );
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error('web-seo security audit ERROR:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
