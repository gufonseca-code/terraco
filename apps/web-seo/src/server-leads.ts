import type { ErrorRequestHandler, Request, RequestHandler, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import {
  type LeadErrorCode,
  type LeadErrorResponse,
  type LeadSubmissionResponse,
  type ValidatedLeadInput,
  validateLeadPayload,
} from './app/core/lead.types';
import { getAdminFirestore } from './app/core/server-admin-firestore';
import { resolveFirebaseEnvConfig } from './app/core/site.config';

export const LEADS_CACHE_CONTROL = 'no-store';
export const DEFAULT_LEADS_RATE_LIMIT_MAX = 5;
export const DEFAULT_LEADS_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const DEFAULT_RECAPTCHA_MIN_SCORE = 0.5;
export const EXPECTED_RECAPTCHA_ACTION = 'submit_lead';
export const DEV_RECAPTCHA_BYPASS_TOKEN = 'dev-bypass-token';

const MAX_RATE_LIMIT_KEYS = 2_000;
const WEBHOOK_TIMEOUT_MS = 4_000;

export interface LeadDocumentRecord {
  readonly name: string;
  readonly preferredChannel: ValidatedLeadInput['preferredChannel'];
  readonly contactValue: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly note: string | null;
  readonly launchSlug: string;
  readonly launchName: string;
  readonly floorPlanTitle: string | null;
  readonly intent: string;
  readonly source: string;
  readonly visitSchedule: ValidatedLeadInput['visitSchedule'];
  readonly utm: ValidatedLeadInput['utm'];
  readonly createdAt: FieldValue;
  readonly createdAtIso: string;
  readonly createdAtBrasilia: string;
  readonly sheetsSynced: boolean;
}

export interface SavedLeadResult {
  readonly leadId: string;
  readonly markSheetsSynced?: (synced: boolean) => Promise<void>;
}

export interface RecaptchaVerificationContext {
  readonly token: string;
  readonly remoteIp: string;
  readonly env: Record<string, string | undefined>;
}

export interface RecaptchaVerificationResult {
  readonly valid: boolean;
  readonly score?: number;
  readonly reason?: string;
}

export interface BrokerNotificationInput {
  readonly leadId: string;
  readonly lead: ValidatedLeadInput;
  readonly createdAtIso: string;
  readonly createdAtBrasilia: string;
  readonly env: Record<string, string | undefined>;
}

export interface RateLimitCheckResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds?: number;
}

export interface IpRateLimiter {
  check(ip: string): RateLimitCheckResult;
  reset(): void;
}

export interface LeadsHandlerOptions {
  readonly env?: Record<string, string | undefined>;
  readonly now?: () => Date;
  readonly rateLimiter?: IpRateLimiter;
  readonly verifyRecaptcha?: (
    ctx: RecaptchaVerificationContext,
  ) => Promise<RecaptchaVerificationResult>;
  readonly saveLead?: (record: LeadDocumentRecord) => Promise<SavedLeadResult>;
  readonly notifyBroker?: (input: BrokerNotificationInput) => Promise<boolean>;
}

const BRASILIA_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function formatBrasiliaTimestamp(date: Date): string {
  return BRASILIA_FORMATTER.format(date);
}

export function extractClientIp(req: Pick<Request, 'ip' | 'headers' | 'socket'>): string {
  const forwardedFor = req.headers?.['x-forwarded-for'];
  const rawForwarded = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
  if (typeof rawForwarded === 'string' && rawForwarded.trim().length > 0) {
    const firstHop = rawForwarded.split(',')[0]?.trim();
    if (firstHop) {
      return firstHop;
    }
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function createInMemoryIpRateLimiter(options?: {
  readonly maxRequests?: number;
  readonly windowMs?: number;
  readonly now?: () => number;
}): IpRateLimiter {
  const maxRequests = Math.max(1, options?.maxRequests ?? DEFAULT_LEADS_RATE_LIMIT_MAX);
  const windowMs = Math.max(1_000, options?.windowMs ?? DEFAULT_LEADS_RATE_LIMIT_WINDOW_MS);
  const now = options?.now ?? Date.now;
  const buckets = new Map<string, number[]>();

  function pruneExpired(cutoff: number): void {
    if (buckets.size < MAX_RATE_LIMIT_KEYS) {
      return;
    }
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
    if (buckets.size >= MAX_RATE_LIMIT_KEYS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }
  }

  return {
    check(ip: string): RateLimitCheckResult {
      const currentMs = now();
      const cutoff = currentMs - windowMs;
      pruneExpired(cutoff);

      const existing = buckets.get(ip) ?? [];
      const active = existing.filter((ts) => ts > cutoff);

      if (active.length >= maxRequests) {
        buckets.set(ip, active);
        const oldestActive = active[0] ?? currentMs;
        const retryAfterMs = Math.max(1_000, oldestActive + windowMs - currentMs);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
        };
      }

      active.push(currentMs);
      buckets.set(ip, active);
      return { allowed: true };
    },
    reset(): void {
      buckets.clear();
    },
  };
}

function isDevBypassAllowed(env: Record<string, string | undefined>): boolean {
  if (env['NODE_ENV'] === 'production') {
    return false;
  }
  return (
    env['LEADS_ALLOW_TEST_RECAPTCHA'] === 'true' ||
    Boolean(env['FIRESTORE_EMULATOR_HOST']) ||
    env['NG_APP_FIREBASE_USE_EMULATORS'] === 'true' ||
    !env['RECAPTCHA_ENTERPRISE_API_KEY']
  );
}

/**
 * Verifies a reCAPTCHA Enterprise token via Google Cloud Assessments API.
 * In non-production local/emulator environments without a configured API key,
 * accepts the explicit `dev-bypass-token` and rejects empty or invalid tokens.
 */
export async function defaultVerifyRecaptchaEnterprise(
  ctx: RecaptchaVerificationContext,
): Promise<RecaptchaVerificationResult> {
  const token = ctx.token.trim();
  if (!token || token.length > 4_096) {
    return { valid: false, reason: 'missing_token' };
  }

  if (token === DEV_RECAPTCHA_BYPASS_TOKEN && isDevBypassAllowed(ctx.env)) {
    return { valid: true, score: 1.0, reason: 'dev_bypass' };
  }

  const firebaseConfig = resolveFirebaseEnvConfig();
  const projectId = ctx.env['RECAPTCHA_ENTERPRISE_PROJECT_ID'] ?? firebaseConfig.projectId;
  const siteKey =
    ctx.env['RECAPTCHA_ENTERPRISE_SITE_KEY'] ?? firebaseConfig.recaptchaEnterpriseSiteKey;
  const apiKey = ctx.env['RECAPTCHA_ENTERPRISE_API_KEY']?.trim();

  if (!projectId || !siteKey || !apiKey) {
    return { valid: false, reason: 'verifier_not_configured' };
  }

  const parsedMinScore = Number.parseFloat(ctx.env['RECAPTCHA_ENTERPRISE_MIN_SCORE'] ?? '');
  const minScore = Number.isFinite(parsedMinScore) ? parsedMinScore : DEFAULT_RECAPTCHA_MIN_SCORE;

  try {
    const endpoint = `https://recaptchaenterprise.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/assessments?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: {
          token,
          siteKey,
          expectedAction: EXPECTED_RECAPTCHA_ACTION,
          userIpAddress: ctx.remoteIp,
        },
      }),
      signal: AbortSignal.timeout(4_000),
    });

    if (!response.ok) {
      return { valid: false, reason: `assessment_http_${response.status}` };
    }

    const assessment = (await response.json()) as {
      tokenProperties?: { valid?: boolean; action?: string; invalidReason?: string };
      riskAnalysis?: { score?: number };
    };

    if (assessment.tokenProperties?.valid !== true) {
      return {
        valid: false,
        reason: assessment.tokenProperties?.invalidReason ?? 'invalid_token',
      };
    }

    const action = assessment.tokenProperties.action;
    if (action && action !== EXPECTED_RECAPTCHA_ACTION) {
      return { valid: false, reason: 'action_mismatch' };
    }

    const score = assessment.riskAnalysis?.score ?? 0;
    if (score < minScore) {
      return { valid: false, score, reason: 'low_score' };
    }

    return { valid: true, score };
  } catch {
    return { valid: false, reason: 'assessment_request_failed' };
  }
}

export async function defaultSaveLeadToFirestore(
  record: LeadDocumentRecord,
): Promise<SavedLeadResult> {
  const db = getAdminFirestore();
  const docRef = await db.collection('leads').add(record);
  return {
    leadId: docRef.id,
    markSheetsSynced: async (synced: boolean) => {
      await docRef.update({ sheetsSynced: synced });
    },
  };
}

/**
 * Triggers a server-side broker notification (webhook / email relay / Google Sheets Apps Script).
 * Returns `true` when the downstream endpoint acknowledges the notification with 2xx.
 */
export async function defaultNotifyBroker(input: BrokerNotificationInput): Promise<boolean> {
  const webhookUrl = input.env['LEADS_WEBHOOK_URL']?.trim();
  if (!webhookUrl) {
    return false;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const secret = input.env['LEADS_WEBHOOK_SECRET']?.trim();
  if (secret) {
    headers['Authorization'] = `Bearer ${secret}`;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        leadId: input.leadId,
        ...input.lead,
        createdAtIso: input.createdAtIso,
        createdAtBrasilia: input.createdAtBrasilia,
      }),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function sendError(
  res: Response,
  status: number,
  code: LeadErrorCode,
  message: string,
  fieldErrors?: LeadErrorResponse['fieldErrors'],
): void {
  const body: LeadErrorResponse = {
    ok: false,
    code,
    message,
    ...(fieldErrors && Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
  };
  res.status(status).setHeader('Cache-Control', LEADS_CACHE_CONTROL).json(body);
}

/**
 * Express error handler for malformed JSON bodies on `POST /api/leads`.
 */
export const leadsJsonErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  const syntaxError = err as { status?: number; type?: string } | undefined;
  if (syntaxError?.type === 'entity.parse.failed' || syntaxError?.status === 400) {
    sendError(res, 400, 'INVALID_PAYLOAD', 'Corpo JSON inválido na solicitação.');
    return;
  }
  if (syntaxError?.type === 'entity.too.large' || syntaxError?.status === 413) {
    sendError(res, 400, 'INVALID_PAYLOAD', 'Os dados enviados excedem o tamanho permitido.');
    return;
  }
  next(err);
};

export function createLeadsHandler(options: LeadsHandlerOptions = {}): RequestHandler {
  const env = options.env ?? process.env;
  const now = options.now ?? (() => new Date());
  const parsedMax = Number.parseInt(env['LEADS_RATE_LIMIT_MAX'] ?? '', 10);
  const parsedWindowMs = Number.parseInt(env['LEADS_RATE_LIMIT_WINDOW_MS'] ?? '', 10);
  const rateLimiter =
    options.rateLimiter ??
    createInMemoryIpRateLimiter({
      maxRequests: Number.isFinite(parsedMax) ? parsedMax : DEFAULT_LEADS_RATE_LIMIT_MAX,
      windowMs: Number.isFinite(parsedWindowMs)
        ? parsedWindowMs
        : DEFAULT_LEADS_RATE_LIMIT_WINDOW_MS,
      now: () => now().getTime(),
    });
  const verifyRecaptcha = options.verifyRecaptcha ?? defaultVerifyRecaptchaEnterprise;
  const saveLead = options.saveLead ?? defaultSaveLeadToFirestore;
  const notifyBroker = options.notifyBroker ?? defaultNotifyBroker;

  return async (req: Request, res: Response): Promise<void> => {
    res.setHeader('Cache-Control', LEADS_CACHE_CONTROL);

    const clientIp = extractClientIp(req);
    const rateLimit = rateLimiter.check(clientIp);
    if (!rateLimit.allowed) {
      if (rateLimit.retryAfterSeconds) {
        res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
      }
      sendError(
        res,
        429,
        'RATE_LIMITED',
        'Muitas solicitações em pouco tempo. Aguarde alguns minutos e tente novamente.',
      );
      return;
    }

    const validation = validateLeadPayload(req.body);
    if (!validation.valid) {
      sendError(res, 400, 'INVALID_PAYLOAD', validation.message, validation.fieldErrors);
      return;
    }

    const bodyRecord = req.body as Record<string, unknown>;
    const rawToken =
      typeof bodyRecord['recaptchaToken'] === 'string' ? bodyRecord['recaptchaToken'] : '';
    const recaptcha = await verifyRecaptcha({
      token: rawToken,
      remoteIp: clientIp,
      env,
    });
    if (!recaptcha.valid) {
      sendError(
        res,
        403,
        'BOT_VERIFICATION_FAILED',
        'Não foi possível validar a verificação de segurança. Recarregue a página ou fale pelo WhatsApp.',
      );
      return;
    }

    const createdDate = now();
    const createdAtIso = createdDate.toISOString();
    const createdAtBrasilia = formatBrasiliaTimestamp(createdDate);
    const lead = validation.data;

    const documentRecord: LeadDocumentRecord = {
      name: lead.name,
      preferredChannel: lead.preferredChannel,
      contactValue: lead.contactValue,
      email: lead.email,
      phone: lead.phone,
      note: lead.note,
      launchSlug: lead.launchSlug,
      launchName: lead.launchName,
      floorPlanTitle: lead.floorPlanTitle,
      intent: lead.intent,
      source: lead.source,
      visitSchedule: lead.visitSchedule,
      utm: lead.utm,
      createdAt: FieldValue.serverTimestamp(),
      createdAtIso,
      createdAtBrasilia,
      sheetsSynced: false,
    };

    try {
      const saved = await saveLead(documentRecord);
      let notificationQueued = false;

      try {
        notificationQueued = await notifyBroker({
          leadId: saved.leadId,
          lead,
          createdAtIso,
          createdAtBrasilia,
          env,
        });
        if (notificationQueued && saved.markSheetsSynced) {
          await saved.markSheetsSynced(true);
        }
      } catch {
        // Lead is already persisted in Firestore; notification failure is non-fatal.
        notificationQueued = false;
      }

      const responseBody: LeadSubmissionResponse = {
        ok: true,
        leadId: saved.leadId,
        preferredChannel: lead.preferredChannel,
        createdAtIso,
        notificationQueued,
      };
      res.status(201).setHeader('Cache-Control', LEADS_CACHE_CONTROL).json(responseBody);
    } catch (error) {
      console.error('[POST /api/leads] Failed to persist lead:', error);
      sendError(
        res,
        500,
        'INTERNAL_ERROR',
        'Não foi possível registrar sua solicitação agora. Tente novamente ou fale pelo WhatsApp.',
      );
    }
  };
}
