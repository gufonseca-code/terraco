import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LEADS_CACHE_CONTROL,
  createInMemoryIpRateLimiter,
  createLeadsHandler,
  leadsJsonErrorHandler,
  type LeadDocumentRecord,
} from './server-leads';

interface TestServer {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startLeadsTestServer(
  options: Parameters<typeof createLeadsHandler>[0] = {},
): Promise<TestServer> {
  const app = express();
  app.set('trust proxy', 1);
  app.post(
    '/api/leads',
    express.json({ limit: '16kb' }),
    leadsJsonErrorHandler,
    createLeadsHandler(options),
  );

  return new Promise<TestServer>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise<void>((resolveClose, rejectClose) => {
            server.close((err) => (err ? rejectClose(err) : resolveClose()));
          }),
      });
    });
  });
}

const VALID_PAYLOAD = {
  name: 'Maria Clara Silva',
  preferredChannel: 'email',
  contactValue: 'maria.clara@exemplo.com.br',
  note: 'Prefiro unidade em andar alto com vista livre.',
  launchSlug: 'prime-view',
  launchName: 'Prime View',
  floorPlanTitle: '2 quartos com suíte',
  intent: 'agendar_visita',
  source: 'web-seo:launch-intent-strip',
  visitSchedule: {
    format: 'videochamada',
    formatLabel: 'Videochamada',
    dateIso: '2026-12-12',
    dateLabel: 'Sáb 12',
    window: 'tarde',
    windowLabel: 'Tarde (14h–17h)',
  },
  recaptchaToken: 'valid-enterprise-token',
  utm: {
    utm_source: 'google',
    utm_medium: 'cpc',
  },
};

describe('POST /api/leads server handler', () => {
  const servers: TestServer[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const srv = servers.pop();
      if (srv) {
        await srv.close();
      }
    }
    vi.restoreAllMocks();
  });

  it('persists valid lead via Admin SDK, notifies broker, marks sheetsSynced, and returns HTTP 201 with Cache-Control: no-store', async () => {
    const savedRecords: LeadDocumentRecord[] = [];
    const markSheetsSynced = vi.fn(async () => undefined);
    const saveLead = vi.fn(async (record: LeadDocumentRecord) => {
      savedRecords.push(record);
      return { leadId: 'lead-abc-123', markSheetsSynced };
    });
    const verifyRecaptcha = vi.fn(async () => ({ valid: true, score: 0.9 }));
    const notifyBroker = vi.fn(async () => true);

    const srv = await startLeadsTestServer({
      now: () => new Date('2026-12-10T18:30:00Z'),
      verifyRecaptcha,
      saveLead,
      notifyBroker,
    });
    servers.push(srv);

    const res = await fetch(`${srv.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(VALID_PAYLOAD),
    });

    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe(LEADS_CACHE_CONTROL);

    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({
      ok: true,
      leadId: 'lead-abc-123',
      preferredChannel: 'email',
      createdAtIso: '2026-12-10T18:30:00.000Z',
      notificationQueued: true,
    });

    expect(verifyRecaptcha).toHaveBeenCalledTimes(1);
    expect(saveLead).toHaveBeenCalledTimes(1);
    expect(notifyBroker).toHaveBeenCalledTimes(1);
    expect(markSheetsSynced).toHaveBeenCalledWith(true);

    const saved = savedRecords[0]!;
    expect(saved.name).toBe('Maria Clara Silva');
    expect(saved.email).toBe('maria.clara@exemplo.com.br');
    expect(saved.phone).toBeNull();
    expect(saved.launchSlug).toBe('prime-view');
    expect(saved.floorPlanTitle).toBe('2 quartos com suíte');
    expect(saved.visitSchedule?.dateIso).toBe('2026-12-12');
    expect(saved.createdAtIso).toBe('2026-12-10T18:30:00.000Z');
    expect(saved.createdAtBrasilia).toContain('10/12/2026');
    expect(saved.sheetsSynced).toBe(false);
  });

  it('rejects malformed payloads and invalid JSON with HTTP 400 and Cache-Control: no-store', async () => {
    const saveLead = vi.fn();
    const srv = await startLeadsTestServer({
      verifyRecaptcha: vi.fn(async () => ({ valid: true, score: 0.9 })),
      saveLead,
    });
    servers.push(srv);

    const invalidFieldsRes = await fetch(`${srv.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...VALID_PAYLOAD,
        name: 'A',
        contactValue: 'not-an-email',
      }),
    });

    expect(invalidFieldsRes.status).toBe(400);
    expect(invalidFieldsRes.headers.get('cache-control')).toBe(LEADS_CACHE_CONTROL);
    const invalidFieldsBody = (await invalidFieldsRes.json()) as {
      ok: boolean;
      code: string;
      fieldErrors?: Record<string, string>;
    };
    expect(invalidFieldsBody.ok).toBe(false);
    expect(invalidFieldsBody.code).toBe('INVALID_PAYLOAD');
    expect(invalidFieldsBody.fieldErrors?.['name']).toBeTruthy();
    expect(invalidFieldsBody.fieldErrors?.['contactValue']).toBeTruthy();

    const invalidJsonRes = await fetch(`${srv.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    expect(invalidJsonRes.status).toBe(400);
    expect(invalidJsonRes.headers.get('cache-control')).toBe(LEADS_CACHE_CONTROL);

    expect(saveLead).not.toHaveBeenCalled();
  });

  it('rejects missing or invalid reCAPTCHA Enterprise tokens with HTTP 403 and Cache-Control: no-store', async () => {
    const saveLead = vi.fn();
    const srv = await startLeadsTestServer({
      verifyRecaptcha: vi.fn(async () => ({ valid: false, reason: 'low_score', score: 0.1 })),
      saveLead,
    });
    servers.push(srv);

    const res = await fetch(`${srv.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...VALID_PAYLOAD, recaptchaToken: 'bot-token' }),
    });

    expect(res.status).toBe(403);
    expect(res.headers.get('cache-control')).toBe(LEADS_CACHE_CONTROL);
    const body = (await res.json()) as { ok: boolean; code: string };
    expect(body.ok).toBe(false);
    expect(body.code).toBe('BOT_VERIFICATION_FAILED');
    expect(saveLead).not.toHaveBeenCalled();
  });

  it('enforces per-IP rate limiting with HTTP 429, Retry-After, and Cache-Control: no-store', async () => {
    const rateLimiter = createInMemoryIpRateLimiter({ maxRequests: 2, windowMs: 60_000 });
    const saveLead = vi.fn(async () => ({ leadId: 'lead-rate-ok' }));
    const srv = await startLeadsTestServer({
      rateLimiter,
      verifyRecaptcha: vi.fn(async () => ({ valid: true, score: 0.9 })),
      saveLead,
      notifyBroker: vi.fn(async () => false),
    });
    servers.push(srv);

    const reqInit: RequestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.42',
      },
      body: JSON.stringify(VALID_PAYLOAD),
    };

    const res1 = await fetch(`${srv.baseUrl}/api/leads`, reqInit);
    const res2 = await fetch(`${srv.baseUrl}/api/leads`, reqInit);
    const res3 = await fetch(`${srv.baseUrl}/api/leads`, reqInit);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
    expect(res3.status).toBe(429);
    expect(res3.headers.get('cache-control')).toBe(LEADS_CACHE_CONTROL);
    expect(Number(res3.headers.get('retry-after'))).toBeGreaterThan(0);

    const body3 = (await res3.json()) as { ok: boolean; code: string };
    expect(body3.ok).toBe(false);
    expect(body3.code).toBe('RATE_LIMITED');
    expect(saveLead).toHaveBeenCalledTimes(2);
  });
});
