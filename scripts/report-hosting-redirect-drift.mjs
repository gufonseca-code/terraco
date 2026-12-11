#!/usr/bin/env node
/**
 * Creates, updates, or closes a GitHub tracking issue when the scheduled
 * Firebase Hosting redirect drift probe fails or recovers.
 *
 * Designed to run with Node.js built-ins only (no `npm ci` required).
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DRIFT_ISSUE_MARKER = '<!-- hosting-redirect-drift-tracker -->';
export const DRIFT_ISSUE_TITLE =
  '[Hosting Drift] Legacy Firebase Hosting mirrors not redirecting to meuterraco.com.br';
export const MAX_LOG_CHARS = 6_000;
const GITHUB_API_BASE = 'https://api.github.com';

export function truncateLog(rawLog, maxChars = MAX_LOG_CHARS) {
  const trimmed = String(rawLog ?? '').trim();
  if (!trimmed) {
    return '(no probe output captured)';
  }
  if (trimmed.length <= maxChars) {
    return trimmed;
  }
  return `${trimmed.slice(0, maxChars)}\n... (truncated ${trimmed.length - maxChars} chars)`;
}

export function buildDriftIssueBody({ runUrl, eventName, logOutput, timestamp }) {
  const excerpt = truncateLog(logOutput);
  return [
    DRIFT_ISSUE_MARKER,
    '## Summary',
    'The automated Firebase Hosting redirect probe detected drift on one or both legacy mirror domains (`https://terraco-a5ff7.web.app`, `https://terraco-a5ff7.firebaseapp.com`).',
    '',
    `- **Detected at (UTC):** \`${timestamp}\``,
    `- **Trigger event:** \`${eventName || 'unknown'}\``,
    ...(runUrl ? [`- **Workflow run:** ${runUrl}`] : []),
    '',
    '## Probe output',
    '```text',
    excerpt,
    '```',
    '',
    '## Remediation',
    '1. Verify OIDC Workload Identity Federation variables (`GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_HOSTING_DEPLOY_SERVICE_ACCOUNT`) are configured (see `infra/setup-hosting-wif.sh`).',
    '2. Trigger the **Deploy Firebase Hosting Redirects** workflow (`.github/workflows/deploy-hosting-redirects.yml`) on `main`, or run `npm run deploy:hosting-redirects` manually.',
    '3. Confirm `npm run verify:hosting-redirects` passes all 12 probes.',
    '',
    '_This issue will be updated on subsequent drift failures and automatically closed once live probes pass again._',
  ].join('\n');
}

export function buildDriftUpdateComment({ runUrl, eventName, logOutput, timestamp }) {
  const excerpt = truncateLog(logOutput);
  return [
    '### Repeated drift probe failure',
    `- **Detected at (UTC):** \`${timestamp}\``,
    `- **Trigger event:** \`${eventName || 'unknown'}\``,
    ...(runUrl ? [`- **Workflow run:** ${runUrl}`] : []),
    '',
    '```text',
    excerpt,
    '```',
  ].join('\n');
}

export function buildRecoveryComment({ runUrl, eventName, timestamp }) {
  return [
    '### Live mirror redirects recovered',
    'All legacy Firebase Hosting mirror probes now return HTTP 301 to `https://meuterraco.com.br` with `X-Robots-Tag: noindex, nofollow`. Closing this tracking issue.',
    '',
    `- **Verified at (UTC):** \`${timestamp}\``,
    `- **Trigger event:** \`${eventName || 'unknown'}\``,
    ...(runUrl ? [`- **Workflow run:** ${runUrl}`] : []),
  ].join('\n');
}

async function githubRequest({ apiBase, token, method = 'GET', endpoint, body, fetchImpl }) {
  const response = await fetchImpl(`${apiBase}${endpoint}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(
      `GitHub API ${method} ${endpoint} failed with HTTP ${response.status}: ${errorText}`,
    );
  }

  return response.json();
}

export async function findOpenDriftIssue({ apiBase, repository, token, fetchImpl }) {
  const issues = await githubRequest({
    apiBase,
    token,
    endpoint: `/repos/${repository}/issues?state=open&per_page=100`,
    fetchImpl,
  });

  if (!Array.isArray(issues)) {
    return null;
  }

  return (
    issues.find(
      (issue) =>
        !issue.pull_request &&
        (String(issue.body ?? '').includes(DRIFT_ISSUE_MARKER) ||
          issue.title === DRIFT_ISSUE_TITLE),
    ) ?? null
  );
}

export async function reportHostingRedirectDrift({
  outcome,
  repository,
  token,
  runUrl = '',
  eventName = '',
  logOutput = '',
  timestamp = new Date().toISOString(),
  apiBase = GITHUB_API_BASE,
  fetchImpl = fetch,
}) {
  if (!repository || !repository.includes('/')) {
    throw new Error(`Invalid GITHUB_REPOSITORY value: "${repository ?? ''}"`);
  }
  if (!token) {
    throw new Error('Missing GITHUB_TOKEN for drift issue reporting');
  }

  const normalizedOutcome = String(outcome ?? '')
    .trim()
    .toLowerCase();
  if (normalizedOutcome !== 'failure' && normalizedOutcome !== 'success') {
    return { action: 'skipped', reason: `unhandled outcome "${outcome}"` };
  }

  const existingIssue = await findOpenDriftIssue({ apiBase, repository, token, fetchImpl });

  if (normalizedOutcome === 'failure') {
    if (existingIssue) {
      await githubRequest({
        apiBase,
        token,
        method: 'POST',
        endpoint: `/repos/${repository}/issues/${existingIssue.number}/comments`,
        body: {
          body: buildDriftUpdateComment({ runUrl, eventName, logOutput, timestamp }),
        },
        fetchImpl,
      });
      return { action: 'commented', issueNumber: existingIssue.number };
    }

    const created = await githubRequest({
      apiBase,
      token,
      method: 'POST',
      endpoint: `/repos/${repository}/issues`,
      body: {
        title: DRIFT_ISSUE_TITLE,
        body: buildDriftIssueBody({ runUrl, eventName, logOutput, timestamp }),
      },
      fetchImpl,
    });
    return { action: 'created', issueNumber: created.number };
  }

  if (!existingIssue) {
    return { action: 'noop' };
  }

  await githubRequest({
    apiBase,
    token,
    method: 'POST',
    endpoint: `/repos/${repository}/issues/${existingIssue.number}/comments`,
    body: {
      body: buildRecoveryComment({ runUrl, eventName, timestamp }),
    },
    fetchImpl,
  });

  await githubRequest({
    apiBase,
    token,
    method: 'PATCH',
    endpoint: `/repos/${repository}/issues/${existingIssue.number}`,
    body: {
      state: 'closed',
      state_reason: 'completed',
    },
    fetchImpl,
  });

  return { action: 'closed', issueNumber: existingIssue.number };
}

async function main() {
  const logFile = process.env.LOG_FILE || '';
  const logOutput = logFile && existsSync(logFile) ? await readFile(logFile, 'utf8') : '';

  const result = await reportHostingRedirectDrift({
    outcome: process.env.PROBE_OUTCOME,
    repository: process.env.GITHUB_REPOSITORY,
    token: process.env.GITHUB_TOKEN,
    runUrl: process.env.RUN_URL || '',
    eventName: process.env.EVENT_NAME || '',
    logOutput,
  });

  console.log(`Hosting redirect drift reporter completed: ${JSON.stringify(result)}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error(
      'Hosting redirect drift reporter ERROR:',
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  });
}
