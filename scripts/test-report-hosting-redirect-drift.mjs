import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DRIFT_ISSUE_MARKER,
  DRIFT_ISSUE_TITLE,
  reportHostingRedirectDrift,
  truncateLog,
} from './report-hosting-redirect-drift.mjs';

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
    text: async () => (typeof payload === 'string' ? payload : JSON.stringify(payload)),
  };
}

function createMockGitHubApi(initialIssues = []) {
  const issues = initialIssues.map((issue) => ({ ...issue }));
  const requests = [];
  let nextIssueNumber = issues.reduce((max, issue) => Math.max(max, issue.number), 10) + 1;

  const fetchImpl = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const parsedUrl = new URL(url);
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ method, pathname: parsedUrl.pathname, search: parsedUrl.search, body });

    if (method === 'GET' && parsedUrl.pathname.endsWith('/issues')) {
      return jsonResponse(
        issues.filter((issue) => issue.state === 'open'),
        200,
      );
    }

    if (method === 'POST' && parsedUrl.pathname.endsWith('/issues')) {
      const created = {
        number: nextIssueNumber++,
        state: 'open',
        title: body.title,
        body: body.body,
      };
      issues.push(created);
      return jsonResponse(created, 201);
    }

    const commentMatch = /\/issues\/(\d+)\/comments$/.exec(parsedUrl.pathname);
    if (method === 'POST' && commentMatch) {
      return jsonResponse({ id: 999, body: body.body }, 201);
    }

    const patchMatch = /\/issues\/(\d+)$/.exec(parsedUrl.pathname);
    if (method === 'PATCH' && patchMatch) {
      const targetNumber = Number.parseInt(patchMatch[1], 10);
      const issue = issues.find((entry) => entry.number === targetNumber);
      if (issue) {
        issue.state = body.state;
        issue.state_reason = body.state_reason;
      }
      return jsonResponse(issue ?? { number: targetNumber, ...body }, 200);
    }

    return jsonResponse('Not found', 404);
  };

  return { fetchImpl, requests, issues };
}

describe('report-hosting-redirect-drift', () => {
  it('truncates long probe logs and handles empty logs cleanly', () => {
    assert.equal(truncateLog('   '), '(no probe output captured)');
    assert.equal(truncateLog('short log', 50), 'short log');

    const truncated = truncateLog('a'.repeat(120), 50);
    assert.ok(truncated.startsWith('a'.repeat(50)));
    assert.match(truncated, /truncated 70 chars/);
  });

  it('creates a new tracking issue on drift failure when none is open (ignoring PRs)', async () => {
    const api = createMockGitHubApi([
      {
        number: 5,
        state: 'open',
        title: DRIFT_ISSUE_TITLE,
        body: DRIFT_ISSUE_MARKER,
        pull_request: { url: 'https://api.github.com/repos/gufonseca-code/terraco/pulls/5' },
      },
    ]);

    const result = await reportHostingRedirectDrift({
      outcome: 'failure',
      repository: 'gufonseca-code/terraco',
      token: 'test-token',
      runUrl: 'https://github.com/gufonseca-code/terraco/actions/runs/123',
      eventName: 'schedule',
      logOutput: 'FAIL https://terraco-a5ff7.web.app/: expected HTTP 301, got HTTP 200',
      timestamp: '2026-12-10T18:00:00.000Z',
      fetchImpl: api.fetchImpl,
    });

    assert.equal(result.action, 'created');
    assert.equal(result.issueNumber, 11);
    const createCall = api.requests.find(
      (req) => req.method === 'POST' && req.pathname === '/repos/gufonseca-code/terraco/issues',
    );
    assert.ok(createCall, 'expected POST /issues call');
    assert.equal(createCall.body.title, DRIFT_ISSUE_TITLE);
    assert.ok(createCall.body.body.includes(DRIFT_ISSUE_MARKER));
    assert.ok(createCall.body.body.includes('expected HTTP 301, got HTTP 200'));
    assert.ok(createCall.body.body.includes('infra/setup-hosting-wif.sh'));
  });

  it('updates the existing open tracking issue with a comment on repeated drift failures', async () => {
    const api = createMockGitHubApi([
      {
        number: 42,
        state: 'open',
        title: DRIFT_ISSUE_TITLE,
        body: `${DRIFT_ISSUE_MARKER}\nInitial drift`,
      },
    ]);

    const result = await reportHostingRedirectDrift({
      outcome: 'failure',
      repository: 'gufonseca-code/terraco',
      token: 'test-token',
      runUrl: 'https://github.com/gufonseca-code/terraco/actions/runs/456',
      eventName: 'schedule',
      logOutput: 'FAIL https://terraco-a5ff7.firebaseapp.com/: expected HTTP 301, got HTTP 200',
      timestamp: '2026-12-11T00:00:00.000Z',
      fetchImpl: api.fetchImpl,
    });

    assert.equal(result.action, 'commented');
    assert.equal(result.issueNumber, 42);
    assert.equal(
      api.requests.filter((req) => req.method === 'POST' && req.pathname.endsWith('/issues'))
        .length,
      0,
      'must not create a duplicate tracking issue',
    );
    const commentCall = api.requests.find((req) => req.pathname.endsWith('/issues/42/comments'));
    assert.ok(commentCall, 'expected comment on existing tracking issue');
    assert.ok(commentCall.body.body.includes('Repeated drift probe failure'));
  });

  it('posts a recovery comment and closes the open tracking issue once probes pass', async () => {
    const api = createMockGitHubApi([
      {
        number: 42,
        state: 'open',
        title: DRIFT_ISSUE_TITLE,
        body: `${DRIFT_ISSUE_MARKER}\nInitial drift`,
      },
    ]);

    const result = await reportHostingRedirectDrift({
      outcome: 'success',
      repository: 'gufonseca-code/terraco',
      token: 'test-token',
      runUrl: 'https://github.com/gufonseca-code/terraco/actions/runs/789',
      eventName: 'schedule',
      timestamp: '2026-12-11T06:00:00.000Z',
      fetchImpl: api.fetchImpl,
    });

    assert.equal(result.action, 'closed');
    assert.equal(result.issueNumber, 42);
    assert.equal(api.issues[0].state, 'closed');
    assert.equal(api.issues[0].state_reason, 'completed');
  });

  it('is a no-op when probes pass and no tracking issue is open', async () => {
    const api = createMockGitHubApi([]);

    const result = await reportHostingRedirectDrift({
      outcome: 'success',
      repository: 'gufonseca-code/terraco',
      token: 'test-token',
      fetchImpl: api.fetchImpl,
    });

    assert.equal(result.action, 'noop');
    assert.equal(api.requests.length, 1);
  });
});
